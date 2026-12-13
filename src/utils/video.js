// LTX 资源库 + MissAV / Jable 视频源
const UA = 'Mozilla/5.0 (Linux; Android 10) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0 Mobile Safari/537.36'

async function fetchTimeout(url, opts = {}, ms = 15000) {
  const ctrl = new AbortController()
  const timer = setTimeout(() => ctrl.abort(), ms)
  try {
    return await fetch(url, { ...opts, signal: ctrl.signal, headers: { 'User-Agent': UA, ...(opts.headers || {}) } })
  } finally {
    clearTimeout(timer)
  }
}

function og(html, prop) {
  const m = html.match(new RegExp('property="og:' + prop + '" content="([^"]+)"'))
  return m ? m[1] : ''
}

// LTX: 详情页 SSR, /movie/<番号>
export async function reqLtx(code) {
  try {
    const link = 'https://ltxlib.dpdns.org/movie/' + code.toUpperCase()
    const r = await fetchTimeout(link)
    if (!r.ok) return null
    const html = await r.text()
    const title = og(html, 'title').replace(/ - Jasna-LTX 资源库$/, '')
    if (!title || !title.toUpperCase().includes(code.toUpperCase())) return null
    return { title, cover: og(html, 'image'), link }
  } catch (e) {
    return null
  }
}

// Dean Edwards packer 解包
function unpackPacker(p, a, c, k) {
  const words = k.split('|')
  const radix = (n) => (n < a ? '' : radix(Math.floor(n / a))) + ((n = n % a) > 35 ? String.fromCharCode(n + 29) : n.toString(36))
  const dict = {}
  for (let i = 0; i < c; i++) dict[radix(i)] = words[i] || radix(i)
  return p.replace(/\b\w+\b/g, (w) => dict[w] || w)
}

// MissAV: 多镜像轮询, 详情页 packed JS 解包出 surrit 源, 换 jmpres 反代
export async function reqMissav(code) {
  const slug = code.toLowerCase()
  const hosts = [
    'https://www.missav06.net',
    'https://www.missav05.com',
    'https://missav.ws/dm247',
    'https://www.thisav.my'
  ]
  for (const base of hosts) {
    try {
      const r = await fetchTimeout(base + '/cn/' + slug, {}, 12000)
      if (!r.ok) continue
      const finalUrl = r.url
      const host = new URL(finalUrl).origin
      const html = (await r.text()).replace(/\\'/g, "'")
      const title = (html.match(/<title>([^<]+)<\/title>/) || [])[1] || ''
      if (!title.toUpperCase().includes(code.toUpperCase())) continue
      let m3u8 = ''
      const packed = html.match(/eval\(function\(p,a,c,k,e,d\)\{[\s\S]*?\}\('([\s\S]*?)',(\d+),(\d+),'([\s\S]*?)'\.split\('\|'\)/)
      if (packed) {
        const unpacked = unpackPacker(packed[1], parseInt(packed[2], 10), parseInt(packed[3], 10), packed[4])
        const src = unpacked.match(/source\s*=\s*'([^']+)'/) || unpacked.match(/(https?:\/\/[^'"\s]+\.m3u8[^'"\s]*)/)
        if (src) {
          const uuid = src[1].match(/surrit\.com\/([0-9a-f-]{36})/i)
          m3u8 = uuid ? host + '/jmpres/' + uuid[1] + '/playlist.m3u8' : src[1]
        }
      }
      return { title: title.replace(/\s*-\s*Miss.*$/, ''), link: finalUrl, m3u8 }
    } catch (e) {
      continue
    }
  }
  // 全部镜像被挡时仍给官方播放页链接
  return { title: code.toUpperCase(), link: 'https://missav.ws/dm247/cn/' + slug, m3u8: '' }
}

export function jableLink(code) {
  return 'https://jable.tv/videos/' + code.toLowerCase() + '/'
}

export function onejavLink(code) {
  return 'https://onejav.com/search/' + encodeURIComponent(String(code).toUpperCase())
}

export async function reqBitsearch(code) {
  try {
    const r = await fetch('https://bitsearch.eu/search?q=' + encodeURIComponent(code), {
      headers: { 'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 Chrome/131.0 Safari/537.36' },
    })
    if (!r.ok) return []
    const html = await r.text()
    const norm = (s) => s.toLowerCase().replace(/[^a-z0-9]/g, '')
    const want = norm(code)
    const seen = new Set()
    const out = []
    for (const m of html.matchAll(/href="(magnet:\?[^"]+)"/g)) {
      const link = m[1].replace(/&#x3D;/gi, '=').replace(/&amp;/g, '&')
      const hash = (link.match(/btih:([a-z0-9]+)/i) || [])[1]
      if (!hash || seen.has(hash)) continue
      const dn = decodeURIComponent((link.match(/[?&]dn=([^&]+)/) || [])[1] || '')
      if (!norm(dn).includes(want)) continue
      seen.add(hash)
      out.push({ name: dn.replace(/^\[bitsearch\.to\]\s*/i, ''), link })
      if (out.length >= 3) break
    }
    return out
  } catch (e) {
    return []
  }
}
