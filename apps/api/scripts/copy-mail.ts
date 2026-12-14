import 'dotenv/config'
import { spawnSync } from 'node:child_process'
import { readFile } from 'node:fs/promises'
import { readLetter } from '../src/modules/auth/outbox.js'

const name = process.argv[2]
if (!/^[0-9a-f-]{36}\.mail$/.test(name) || !process.env.OUTBOX_SECRET) {
  throw new Error('Chọn tên tệp .mail trong storage/dev-mail và kiểm tra khóa local.')
}
const file = await readFile('../../storage/dev-mail/' + name)
const letter = readLetter(file, process.env.OUTBOX_SECRET)
const input = process.argv[3] === 'token' ? new URL(letter.link).hash.slice(7) : letter.link
const [command, ...args] = process.platform === 'win32' ? ['clip.exe']
  : process.platform === 'darwin' ? ['pbcopy'] : ['xclip', '-selection', 'clipboard']
const result = spawnSync(command, args, { input, stdio: ['pipe', 'ignore', 'ignore'] })
if (result.status !== 0) throw new Error('Không thể sao chép vào clipboard local.')
console.log(letter.subject + ' — đã sao chép. Xóa clipboard sau khi sử dụng.')
