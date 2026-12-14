import { spawn } from 'node:child_process'
import { existsSync } from 'node:fs'
import { readFile, stat, writeFile } from 'node:fs/promises'
import { join, resolve } from 'node:path'
import { BadRequestException, ServiceUnavailableException } from '@nestjs/common'
import { reserve, MiB } from './storage.js'

export function tool(name: 'ffmpeg' | 'ffprobe') {
  const portable = resolve('../../storage/tools', name + (process.platform === 'win32' ? '.exe' : ''))
  return process.env[name.toUpperCase() + '_PATH'] || (existsSync(portable) ? portable : name)
}

export function run(name: 'ffmpeg' | 'ffprobe', args: string[], cwd: string, signal?: AbortSignal, timeout = 30000) {
  return new Promise<string>((accept, reject) => {
    const child = spawn(tool(name), ['-v', 'error', ...args], {
      cwd, windowsHide: true, shell: false, signal, killSignal: 'SIGKILL', stdio: ['ignore', 'pipe', 'ignore'],
    })
    const timer = setTimeout(() => child.kill('SIGKILL'), timeout)
    let output = ''
    child.stdout.on('data', chunk => {
      output += chunk
      if (output.length > 65536) child.kill('SIGKILL')
    })
    child.on('error', () => {
      clearTimeout(timer)
      reject(new ServiceUnavailableException())
    })
    child.on('close', code => {
      clearTimeout(timer)
      if (code === 0) accept(output)
      else reject(new BadRequestException())
    })
  })
}

const input = ['-protocol_whitelist', 'file', '-f', 'mov', '-enable_drefs', '0', '-i']
export async function probe(path: string, dir: string) {
  const json = await run('ffprobe', [...input, path, '-show_entries',
    'stream=codec_type,codec_name,width,height:format=duration', '-of', 'json'], dir)
  const data: { streams: { codec_name: string, codec_type: string, width: number, height: number }[], format: {duration: string} } = JSON.parse(json)
  const video = data.streams.find(s => s.codec_type === 'video')
  const duration = Number(data.format.duration)
  if (!video || !video.codec_name || !(video.height >= 144 && video.height <= 2160 && video.width >= 144 &&
      video.width <= 4096 && duration > 0 && duration <= 10800)) throw new BadRequestException()
  return { duration, width: video.width, height: video.height, codec: video.codec_name,
    audio: data.streams.find(s => s.codec_type === 'audio')?.codec_name ?? null }
}

const encode = ['-map', '0:v:0', '-map', '0:a:0?', '-map_metadata', '-1', '-map_chapters', '-1',
  '-c:v', 'libx264', '-threads', '2', '-preset', 'veryfast', '-pix_fmt', 'yuv420p', '-c:a', 'aac',
  '-ac', '2', '-b:a', '128k', '-force_key_frames', 'expr:gte(t,n_forced*4)']

export async function mp4(path: string, dir: string, signal?: AbortSignal) {
  await run('ffmpeg', ['-nostdin', '-noautorotate', ...input, path, ...encode,
    '-vf', 'scale=trunc(iw/2)*2:trunc(ih/2)*2', '-maxrate', '8M', '-bufsize', '16M',
    '-movflags', '+faststart', 'video.mp4'], dir, signal, 1800000)
  return probe(join(dir, 'video.mp4'), dir)
}

export async function transcode(path: string, dir: string, signal: AbortSignal, progress: (n: number) => Promise<void>) {
  const original = await probe(path, dir)
  await reserve(dir, Math.ceil(original.duration * 3 * MiB))
  const info = await mp4(path, dir, signal)
  if (info.codec !== 'h264' || (original.audio && info.audio !== 'aac') ||
      Math.abs(info.duration - original.duration) > 1) throw new BadRequestException()
  await progress(35)
  const heights = [...new Set([Math.min(info.height, 1080), 720, 480, 360, 240, 144])].filter(h => h <= info.height)
  const variants = []
  const master = ['#EXTM3U', '#EXT-X-VERSION:3']
  for (const height of heights) {
    const width = Math.floor(info.width * height / info.height / 2) * 2
    const rate = Math.max(220, Math.round(width * height * 0.0025))
    await run('ffmpeg', ['-nostdin', ...input, 'video.mp4', ...encode, '-vf', 'scale=' + width + ':' + height,
      '-b:v', rate + 'k', '-maxrate', rate + 'k', '-bufsize', rate * 2 + 'k', '-f', 'hls', '-hls_time', '4',
      '-hls_playlist_type', 'vod', '-hls_flags', 'independent_segments', '-hls_segment_filename',
      height + '-%05d.ts', height + '.m3u8'], dir, signal, 1800000)
    const list = await readFile(join(dir, height + '.m3u8'), 'utf8')
    const segments = list.split(/\r?\n/).filter(line => line && !line.startsWith('#'))
    if (!list.includes('#EXT-X-ENDLIST') || !segments.length) throw new BadRequestException()
    for (const segment of segments) {
      if (!/^\d+-\d{5}\.ts$/.test(segment) || !(await stat(join(dir, segment))).size) throw new BadRequestException()
    }
    const bitrate = (rate + 160) * 1000
    variants.push({ height, bitrate })
    master.push('#EXT-X-STREAM-INF:BANDWIDTH=' + bitrate + ',RESOLUTION=' + width + 'x' + height, height + '.m3u8')
    await progress(35 + Math.floor(60 * variants.length / heights.length))
  }
  await writeFile(join(dir, 'master.m3u8'), master.join('\n') + '\n', { flag: 'wx' })
  return { variants, info }
}
