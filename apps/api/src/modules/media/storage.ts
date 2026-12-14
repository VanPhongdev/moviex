import { BadRequestException, NotFoundException, ServiceUnavailableException } from '@nestjs/common'
import { randomUUID, createHash } from 'node:crypto'
import { createReadStream } from 'node:fs'
import { lstat, mkdir, open, statfs, unlink, readdir, rmdir } from 'node:fs/promises'
import { resolve, join } from 'node:path'
import type { Request } from 'express'
import { FileInterceptor } from '@nestjs/platform-express'

export const MiB = 1024 ** 2
export const limits = {
  LOGO: 2, FAVICON: 2, VIDEO: 1024, TRAILER: 100, AVATAR: 2, SUBTITLE: 1, POSTER: 8, BACKDROP: 8, BANNER: 8, PORTRAIT: 8, THUMBNAIL: 8,
}
export type Kind = keyof typeof limits
export type Upload = { path: string, mimetype: string, originalname: string, size: number }
const part = /^[a-zA-Z0-9_-]+(?:\.[a-zA-Z0-9]+)?$/

async function directory(...components: string[]) {
  let dir = resolve('../..')
  for (const name of ['storage', process.env.NODE_ENV === 'test' ? 'media-test' : 'media', ...components]) {
    if (!part.test(name)) throw new BadRequestException()
    dir = join(dir, name)
    await mkdir(dir, { mode: 0o700 }).catch(error => {
      if (error.code !== 'EEXIST') throw error
    })
    if (!(await lstat(dir)).isDirectory()) throw new BadRequestException()
  }
  return dir
}

export async function reserve(path: string, bytes: number) {
  const disk = await statfs(path)
  if (disk.bavail * disk.bsize < bytes + 256 * MiB) throw new ServiceUnavailableException()
}

export interface Storage {
  allocate(publicAsset: boolean): Promise<string>
  file(key: string, name: string): Promise<string>
  remove(key: string): Promise<void>
}

export class LocalStorage implements Storage {
  async allocate(publicAsset: boolean) {
    const key = (publicAsset ? 'public/' : 'private/') + randomUUID()
    await directory(...key.split('/'))
    return key
  }

  async folder(key: string) {
    if (!/^(public|private)\/[a-f0-9-]{36}$/.test(key)) throw new NotFoundException()
    return directory(...key.split('/'))
  }

  async file(key: string, name: string) {
    if (!part.test(name)) throw new NotFoundException()
    const path = join(await this.folder(key), name)
    const info = await lstat(path).catch(() => null)
    if (!info?.isFile() || info.nlink !== 1) throw new NotFoundException()
    return path
  }

  async remove(key: string) {
    const dir = await this.folder(key)
    for (const name of await readdir(dir)) await unlink(await this.file(key, name))
    await rmdir(dir)
  }
}

export const disk = new LocalStorage()
export const incoming = () => directory('incoming')
export const multipart = (avatar = false) => FileInterceptor('file', {
  preservePath: true,
  limits: (req: Request) => {
    const kind = avatar ? 'AVATAR' : req.query.kind
    const mb = typeof kind === 'string' && Object.hasOwn(limits, kind) ? limits[kind as Kind] : 1
    return { files: 1, fields: 0, parts: 2, fileSize: mb * MiB + 1 }
  },
  dest: (_req: Request, _file: unknown, cb: (e: unknown, dir?: string) => void) => {
    incoming().then(async dir => {
      await reserve(dir, (avatar ? 2 : 1024) * MiB)
      cb(null, dir)
    }).catch(cb)
  },
})

export async function digest(path: string) {
  const hash = createHash('sha256')
  for await (const chunk of createReadStream(path)) hash.update(chunk)
  return hash.digest('hex')
}

export async function signature(path: string) {
  const handle = await open(path, 'r')
  try {
    const bytes = Buffer.alloc(16)
    await handle.read(bytes)
    return bytes
  } finally { await handle.close() }
}
