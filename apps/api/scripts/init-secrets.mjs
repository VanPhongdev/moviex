import { randomBytes } from 'node:crypto'
import { readFileSync, writeFileSync } from 'node:fs'
import { parse } from 'dotenv'

for (const file of ['.env', '.env.test']) {
  let text = readFileSync(file, 'utf8')
  const original = text
  for (const name of ['AUTH_ACCESS_SECRET', 'AUTH_REFRESH_SECRET', 'OUTBOX_SECRET']) {
    if (parse(text)[name]) continue
    const entry = name + '=' + randomBytes(48).toString('base64url')
    const blank = new RegExp('^' + name + '=[ \\t]*(?=\\r?$)', 'm')
    if (blank.test(text)) text = text.replace(blank, entry)
    else if (!(name in parse(text))) text = text.trimEnd() + '\n' + entry + '\n'
    else throw new Error('Kiểm tra dòng trống của biến ' + name)
  }
  if (original !== text) writeFileSync(file, text, { mode: 0o600 })
  console.log(file + ': đã kiểm tra khóa local')
}
