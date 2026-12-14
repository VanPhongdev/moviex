import { readFileSync, writeFileSync } from 'node:fs'

const schema = readFileSync('prisma/schema.prisma', 'utf8').replaceAll('\r', '')
const blocks = type => [...schema.matchAll(new RegExp(type + ' (\\w+) \\{([^}]+)\\}', 'g'))]
const models = blocks('model')
const edges = []
const erd = ['@startuml', 'hide circle', 'skinparam linetype ortho', 'left to right direction']
const dictionary = [
  '# Từ điển dữ liệu MovieX',
  'Sinh từ schema bằng npm run db:docs. Dấu ? cho phép NULL. Mọi FK dùng RESTRICT cả khi xóa và đổi khóa. MySQL tự thêm chỉ mục hỗ trợ FK còn thiếu. Các chỉ mục liệt kê bên dưới là khai báo Prisma.',
  'Ưu tiên deletedAt cho nội dung, tài khoản và tương tác có xóa mềm. Giữ lịch sử, sự kiện và audit. Thu hồi phiên bằng revokedAt, tiêu thụ token bằng usedAt. Xóa liên kết hoặc dữ liệu cá nhân chỉ qua thao tác được phân quyền. Không xóa dây chuyền.',
  'CHECK trong migration yêu cầu điểm 1–10, IMDb 0–10, thời lượng dương, tiến độ trong phạm vi, cửa sổ banner hợp lệ, tài nguyên công khai đúng loại và số mùa/tập theo kind. Giờ UTC, thời lượng tính bằng giây, sizeBytes tính bằng byte. storageKey là khóa nội bộ. Không lưu mật khẩu, token hoặc dữ liệu nhị phân nguyên bản.',
  '## Enum',
  ...blocks('enum').map(([, name, body]) => '**' + name + '** — ' + body.trim().split(/\s+/).join(', ')),
]

for (const [, name, body] of models) {
  erd.push('entity ' + name + ' {')
  const fields = ['| Trường | Kiểu | Thuộc tính |', '|---|---|---|']
  const constraints = []
  for (const raw of body.trim().split('\n')) {
    const line = raw.trim().replace(/\s+/g, ' ')
    if (!line) continue
    if (line.startsWith('@@')) {
      constraints.push(line)
      continue
    }
    const [field, type, ...attrs] = line.split(' ')
    if (line.includes('@relation')) {
      if (!line.includes('fields:')) continue
      const match = line.match(/fields: \[([^\]]+)\], references: \[([^\]]+)\]/)
      const target = type.replace('?', '')
      const cardinality = type.endsWith('?') ? '|o' : '||'
      const inverse = name === 'NotificationPreference' ? 'o|' : 'o{'
      const key = name + '_' + match[1].replaceAll(', ', '_') + '_fkey'
      edges.push(target + ' ' + cardinality + '--' + inverse + ' ' + name + ' : ' + key)
      constraints.push('FK (' + match[1] + ') → ' + target + '(' + match[2] + ')')
    } else {
      fields.push('| ' + field + ' | ' + type + ' | ' + attrs.join(' ') + ' |')
      erd.push('  ' + (type.endsWith('?') ? '' : '* ') + field + ' : ' + type.replace('?', ''))
    }
  }
  erd.push('}')
  dictionary.push('## ' + name, fields.join('\n'), ...constraints.map(c => '- ' + c))
}
const totals = models.length + ' bảng nghiệp vụ, ' + edges.length + ' khóa ngoại'
erd.push(...edges, 'title MovieX — ' + totals, '@enduml')
dictionary.splice(1, 0, totals + '. Không tính _prisma_migrations.')
writeFileSync('../../docs/DB_ERD.puml', erd.join('\n') + '\n')
writeFileSync('../../docs/DB_DICTIONARY.md', dictionary.join('\n\n') + '\n')
console.log(totals)
