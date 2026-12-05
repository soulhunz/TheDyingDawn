// Internet play without a VPN: exposes the local room through a Cloudflare Quick Tunnel
// (https://<random-words>.trycloudflare.com). No account, no port forwarding.
// The cloudflared binary is downloaded on first use from Cloudflare's official GitHub
// release and verified against a pinned SHA-256 before it is ever executed.
import { spawn, execFile } from 'node:child_process'
import { createHash } from 'node:crypto'
import { createWriteStream } from 'node:fs'
import { mkdir, rm, rename, chmod, readFile, writeFile, access } from 'node:fs/promises'
import { join } from 'node:path'
import { Readable } from 'node:stream'
import { pipeline } from 'node:stream/promises'
import { TUNNEL_URL_RE } from '../src/game/net.js'

export const CLOUDFLARED_VERSION = '2026.12.0'

// asset name + sha256 from https://github.com/cloudflare/cloudflared/releases/tag/2026.12.0
const ASSETS = {
  'win32-x64': { file: 'cloudflared-windows-amd64.exe', sha256: 'd0e5ea55d46d0d28e5b55029f5a960b08751594634eb75e43652aeeb0082bcba' },
  'win32-ia32': { file: 'cloudflared-windows-386.exe', sha256: '77b5d4ca359c6672b8a4904777cdb073f868cad23c52d5bedf7d245ed545e7c4' },
  'linux-x64': { file: 'cloudflared-linux-amd64', sha256: '55a73f40dfac9bee4a3bde83d8e8ff9364ba35816c4921adca949dc4fb9ba3ef' },
  'darwin-x64': { file: 'cloudflared-darwin-amd64.tgz', sha256: '09d1bf18ac1659e14d008e4111be2e312b0227173ace39f96219c8e1fa3bf5a7', tgz: true },
  'darwin-arm64': { file: 'cloudflared-darwin-arm64.tgz', sha256: '898c3fbb9660b56c1badc03e9cb978e9c503c206dc9ce611126da681de726d60', tgz: true }
}


export function assetFor (platform = process.platform, arch = process.arch) {
  const asset = ASSETS[`${platform}-${arch}`]
  if (!asset) throw new Error(`ยังไม่รองรับระบบ ${platform}-${arch} สำหรับโหมดออนไลน์`)
  return asset
}

async function sha256File (path) {
  return createHash('sha256').update(await readFile(path)).digest('hex')
}

async function exists (path) {
  try { await access(path); return true } catch { return false }
}

/**
 * Make sure a verified cloudflared binary exists in `dir`. Returns its path.
 * @param {string} dir writable folder (e.g. Electron userData/bin)
 * @param {(p:{stage:string, percent?:number})=>void} onProgress
 */
export async function ensureCloudflared (dir, onProgress = () => {}) {
  const asset = assetFor()
  const binName = process.platform === 'win32' ? `cloudflared-${CLOUDFLARED_VERSION}.exe` : `cloudflared-${CLOUDFLARED_VERSION}`
  const binPath = join(dir, binName)
  const marker = join(dir, `${binName}.verified`)
  if (await exists(binPath) && await exists(marker)) return binPath

  await mkdir(dir, { recursive: true })
  const url = `https://github.com/cloudflare/cloudflared/releases/download/${CLOUDFLARED_VERSION}/${asset.file}`
  const tmp = join(dir, `${asset.file}.download`)
  onProgress({ stage: 'download', percent: 0 })

  const res = await fetch(url)
  if (!res.ok || !res.body) throw new Error(`ดาวน์โหลด cloudflared ไม่สำเร็จ (HTTP ${res.status})`)
  const total = Number(res.headers.get('content-length')) || 0
  let received = 0
  let lastPct = -1
  const hash = createHash('sha256')
  const body = Readable.fromWeb(res.body)
  body.on('data', chunk => {
    hash.update(chunk)
    received += chunk.length
    const pct = total ? Math.floor((received / total) * 100) : 0
    if (pct !== lastPct) { lastPct = pct; onProgress({ stage: 'download', percent: pct }) }
  })
  await pipeline(body, createWriteStream(tmp))

  const digest = hash.digest('hex')
  if (digest !== asset.sha256) {
    await rm(tmp, { force: true })
    throw new Error('ไฟล์ cloudflared ที่ดาวน์โหลดไม่ตรงกับลายเซ็น SHA-256 — ยกเลิกเพื่อความปลอดภัย')
  }

  onProgress({ stage: 'install' })
  if (asset.tgz) {
    const outDir = join(dir, `extract-${CLOUDFLARED_VERSION}`)
    await mkdir(outDir, { recursive: true })
    await new Promise((resolve, reject) => execFile('tar', ['-xzf', tmp, '-C', outDir], err => (err ? reject(err) : resolve())))
    await rename(join(outDir, 'cloudflared'), binPath)
    await rm(outDir, { recursive: true, force: true })
    await rm(tmp, { force: true })
  } else {
    await rename(tmp, binPath)
  }
  if (process.platform !== 'win32') await chmod(binPath, 0o755)
  // remember the verified hash of the final binary so we can re-check it cheaply
  await writeFile(marker, await sha256File(binPath))
  return binPath
}

/**
 * Start a quick tunnel to http://localhost:<port>.
 * @returns {Promise<{url:string, code:string, stop:()=>void, child:import('node:child_process').ChildProcess}>}
 */
export function startTunnel (binPath, port, { timeoutMs = 45000, log = () => {} } = {}) {
  return new Promise((resolve, reject) => {
    const child = spawn(binPath, ['tunnel', '--no-autoupdate', '--url', `http://localhost:${port}`], {
      windowsHide: true,
      stdio: ['ignore', 'pipe', 'pipe']
    })
    let done = false
    let output = ''
    const stop = () => { if (!child.killed && child.exitCode === null) child.kill() }

    const timer = setTimeout(() => {
      if (done) return
      done = true
      stop()
      reject(new Error('เปิดลิงก์ออนไลน์ไม่ทันเวลา — ตรวจสอบอินเทอร์เน็ตหรือไฟร์วอลล์แล้วลองใหม่'))
    }, timeoutMs)

    const onData = buf => {
      const text = buf.toString()
      output = (output + text).slice(-4000)
      log(text)
      const m = TUNNEL_URL_RE.exec(text)
      if (m && !done) {
        done = true
        clearTimeout(timer)
        resolve({ url: m[0], code: m[1], stop, child })
      }
    }
    child.stdout.on('data', onData)
    child.stderr.on('data', onData)
    child.on('error', err => {
      if (done) return
      done = true
      clearTimeout(timer)
      reject(new Error(`เรียก cloudflared ไม่ได้: ${err.message}`))
    })
    child.on('exit', code => {
      if (done) return
      done = true
      clearTimeout(timer)
      const hint = /429|Too Many Requests/i.test(output) ? ' (Cloudflare จำกัดการสร้างลิงก์ชั่วคราว รอสักครู่แล้วลองใหม่)' : ''
      reject(new Error(`cloudflared หยุดทำงาน (code ${code})${hint}`))
    })
  })
}
