import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import process from 'node:process'

export interface Comment {
  time: number
  mode: number
  color: number
  text: string
}

const entities = new Map([['amp', '&'], ['lt', '<'], ['gt', '>'], ['quot', '"'], ['apos', '\'']])

function parseComments(xml: string) {
  if (!xml.includes('</i>'))
    throw new Error('Invalid danmaku XML')

  const comments: Comment[] = []
  for (const [, fields, body] of xml.matchAll(/<d p="([^"]+)"[^>]*>([^<]*)<\/d>/g)) {
    const [time, mode, , color] = fields.split(',', 4).map(Number)
    if (!Number.isFinite(time) || time < 0 || ![1, 2, 3, 4, 5].includes(mode) || !Number.isInteger(color))
      continue

    const text = body.replace(/&(amp|lt|gt|quot|apos|#\d+|#x[\da-f]+);/gi, (_, name: string) => {
      if (!name.startsWith('#'))
        return entities.get(name) ?? _
      const code = Number(name.slice(1).replace(/^x/i, '0x'))
      return code <= 0x10FFFF ? String.fromCodePoint(code) : ''
    }).replace(/[\p{Cc}\p{Zl}\p{Zp}]/gu, ' ').trim()
    if (text)
      comments.push({ time, mode, color, text })
  }
  return comments.sort((a, b) => a.time - b.time)
}

async function getComments(cid: number) {
  const response = await fetch(`https://comment.bilibili.com/${cid}.xml`, { signal: AbortSignal.timeout(8000) })
  if (!response.ok)
    throw new Error(`Danmaku request failed: ${response.status}`)
  return parseComments(await response.text())
}

function timestamp(seconds: number) {
  const cs = Math.round(seconds * 100)
  const pair = (n: number) => String(Math.floor(n) % 60).padStart(2, '0')
  return `${Math.floor(cs / 360000)}:${pair(cs / 6000)}:${pair(cs / 100)}.${String(cs % 100).padStart(2, '0')}`
}

function renderAss(comments: Comment[]) {
  // CoreText can select the Thin face of variable Noto Sans SC even with bold enabled.
  const font = process.platform === 'darwin' ? 'PingFangSC-Semibold' : 'Noto Sans SC'
  const lines = [
    '[Script Info]',
    'ScriptType: v4.00+',
    'PlayResX: 1920',
    'PlayResY: 1080',
    'ScaledBorderAndShadow: yes',
    'WrapStyle: 2',
    '[V4+ Styles]',
    'Format: Name, Fontname, Fontsize, PrimaryColour, SecondaryColour, OutlineColour, BackColour, Bold, Italic, Underline, StrikeOut, ScaleX, ScaleY, Spacing, Angle, BorderStyle, Outline, Shadow, Alignment, MarginL, MarginR, MarginV, Encoding',
    `Style: Default,${font},42,&H1AFFFFFF,&H00FFFFFF,&H66000000,&H00000000,-1,0,0,0,100,100,0,0,1,1.2,0,7,0,0,0,1`,
    '[Events]',
    'Format: Layer, Start, End, Style, Name, MarginL, MarginR, MarginV, Effect, Text',
  ]
  // Reserve the first and last two rows for fixed comments.
  const available = Array.from<number>({ length: 16 }).fill(0)
  for (const { time, mode, color, text } of comments) {
    const first = mode === 5 ? 0 : mode === 4 ? 14 : 2
    const limit = first === 2 ? 14 : first + 2
    let row = first
    while (row < limit && available[row] > time)
      row++
    if (row === limit)
      continue

    const y = 12 + row * 52
    let duration = 5
    let position = `\\an8\\pos(960,${y})`
    if (first === 2) {
      // Equal speed prevents overtaking. Reuse the row once the tail clears the right edge.
      const width = Array.from(text).length * 48
      duration = (1920 + width) / 240
      available[row] = time + (width + 48) / 240
      position = `\\move(1920,${y},${-width},${y})`
    }
    else {
      available[row] = time + duration
    }

    const bgr = ((color & 255) << 16 | (color & 0xFF00) | (color >> 16 & 255)).toString(16).padStart(6, '0')
    const safe = text.replaceAll('\\', '＼').replaceAll('{', '｛').replaceAll('}', '｝')
    lines.push(`Dialogue: 0,${timestamp(time)},${timestamp(time + duration)},Default,,0,0,0,,{${position}\\c&H${bgr}&}${safe}`)
  }
  return `${lines.join('\n')}\n`
}

// Rebuild the visible window from playback time so seeking in either direction works.
export function visibleComments(comments: Comment[], time: number, rows: number) {
  let lo = 0
  let hi = comments.length
  while (lo < hi) {
    const mid = (lo + hi) >> 1
    if (comments[mid].time <= time)
      lo = mid + 1
    else
      hi = mid
  }
  let start = lo
  while (start > 0 && lo - start < rows && comments[start - 1].time > time - 6)
    start--
  return comments.slice(start, lo)
}

function cacheRoot() {
  if (process.platform === 'darwin')
    return path.join(os.homedir(), 'Library', 'Caches')
  if (process.platform === 'win32')
    return process.env.LOCALAPPDATA || path.join(os.homedir(), 'AppData', 'Local')
  return process.env.XDG_CACHE_HOME || path.join(os.homedir(), '.cache')
}

const directory = path.join(cacheRoot(), 'blivec', 'danmaku')
const lifetime = 7 * 24 * 60 * 60 * 1000

function fresh(file: string) {
  try {
    const stat = fs.statSync(file)
    return stat.size > 0 && Date.now() - stat.mtimeMs < lifetime
  }
  catch {
    return false
  }
}

export function cleanDanmakuCache() {
  try {
    for (const name of fs.readdirSync(directory)) {
      if (!/^v\d+-\d+\.(?:json|ass)(?:\.\d+\.tmp)?$/.test(name))
        continue
      const file = path.join(directory, name)
      if (!fresh(file))
        fs.rmSync(file, { force: true })
    }
  }
  catch {
    // The cache may be missing or read-only.
  }
}

function save(file: string, data: string, modified: Date) {
  const temp = `${file}.${process.pid}.tmp`
  try {
    fs.mkdirSync(directory, { recursive: true })
    fs.writeFileSync(temp, data)
    fs.utimesSync(temp, modified, modified)
    fs.renameSync(temp, file)
    return true
  }
  catch {
    return false
  }
}

export async function loadDanmaku(cid: number, mode: 'ass' | 'terminal') {
  const base = path.join(directory, `v3-${cid}`)
  const ass = `${base}.ass`
  const json = `${base}.json`
  if (mode === 'ass' && fresh(ass))
    return { file: ass }

  let comments: Comment[] | undefined
  let modified = new Date()
  if (fresh(json)) {
    try {
      modified = fs.statSync(json).mtime
      comments = JSON.parse(fs.readFileSync(json, 'utf8'))
    }
    catch {
      // Rebuild from the source when the cached data is unreadable.
    }
  }
  if (!comments) {
    comments = await getComments(cid)
    modified = new Date()
    save(json, JSON.stringify(comments), modified)
  }
  if (mode === 'terminal' || !comments.length)
    return { comments }

  // Both files expire together even when terminal playback populated the cache first.
  const data = renderAss(comments)
  if (save(ass, data, modified))
    return { file: ass }

  const temp = fs.mkdtempSync(path.join(os.tmpdir(), 'blivec-'))
  process.once('exit', () => fs.rmSync(temp, { recursive: true, force: true }))
  const file = path.join(temp, 'danmaku.ass')
  fs.writeFileSync(file, data)
  return { file }
}
