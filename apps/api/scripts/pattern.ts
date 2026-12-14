import { randomUUID } from 'node:crypto'
import { join } from 'node:path'
import { stat, writeFile } from 'node:fs/promises'
import { incoming } from '../src/modules/media/storage.js'
import { run } from '../src/modules/media/ffmpeg.js'

export async function pattern(seconds = 8) {
  const dir = await incoming()
  const path = join(dir, randomUUID() + '.mp4')
  await run('ffmpeg', ['-nostdin', '-f', 'lavfi', '-i', 'testsrc2=size=640x360:rate=24',
    '-f', 'lavfi', '-i', 'sine=frequency=440:sample_rate=44100', '-t', String(seconds),
    '-c:v', 'libx264', '-threads', '2', '-pix_fmt', 'yuv420p', '-c:a', 'aac', path], dir)
  return { path, originalname: 'pattern.mp4', mimetype: 'video/mp4', size: (await stat(path)).size }
}

export async function caption() {
  const path = join(await incoming(), randomUUID() + '.vtt')
  await writeFile(path, 'WEBVTT\n\n00:00:00.000 --> 00:00:02.000\nMovieX · Video kiểm thử\n\n00:00:02.000 --> 00:00:05.000\nMẫu hình và âm thanh tạo bằng FFmpeg.\n')
  return { path, originalname: 'pattern.vtt', mimetype: 'text/vtt', size: (await stat(path)).size }
}
