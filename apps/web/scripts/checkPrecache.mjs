// 서비스 워커의 precache 항목마다 integrity가 있고 실제 파일과 같은지 확인한다. 다르면 앱 업데이트 설치가 계속 실패한다.
// 인자가 없으면 dist를, 주소를 주면 배포된 파일을 본다: node scripts/checkPrecache.mjs https://<Pages 주소>
import { createHash } from 'node:crypto'
import { readFile } from 'node:fs/promises'
import vm from 'node:vm'

const base = process.argv[2]

async function read(path) {
  if (!base) return readFile(new URL(`../dist/${path}`, import.meta.url))
  const response = await fetch(new URL(path, base))
  if (!response.ok) throw new Error(`${path}: ${response.status}`)
  return Buffer.from(await response.arrayBuffer())
}

// sw.js를 실제로 실행하되 workbox 대신 precache 목록만 받아 두는 가짜를 넘긴다.
let entries = []
const workbox = new Proxy({}, {
  get: (_, name) => function () { if (name === 'precacheAndRoute') entries = arguments[0] },
})
const define = (_, factory) => factory(workbox)
vm.runInNewContext((await read('sw.js')).toString(), { self: { define, addEventListener() {} }, define })

// 플러그인이 아이콘과 manifest를 integrity 없이 한 번 더 넣는다. workbox는 주소와 revision이 같으면 한 항목으로 다룬다.
const integrities = new Map()
for (const { url, revision, integrity } of entries) {
  const key = `${url} ${revision}`
  integrities.set(key, integrity ?? integrities.get(key))
}

const failures = []
await Promise.all([...integrities].map(async ([key, integrity]) => {
  const url = key.split(' ')[0]
  try {
    const actual = `sha256-${createHash('sha256').update(await read(url)).digest('base64')}`
    if (integrity !== actual) failures.push(`${url}: ${integrity ?? 'integrity 없음'} != ${actual}`)
  } catch (error) {
    failures.push(`${url}: ${error.message}`)
  }
}))
if (!integrities.size) failures.push('sw.js에서 precache 목록을 찾지 못함')

for (const failure of failures) console.error(`FAIL  ${failure}`)
console.log(`precache ${integrities.size}개 중 실패 ${failures.length}개`)
process.exitCode = failures.length ? 1 : 0
