const {test} = require('node:test')
const assert = require('node:assert/strict')
const {once} = require('node:events')
const {startHealthServer} = require('./health')

test('HTTP monitor follows Discord readiness without exposing configuration',async t=>{
  let ready = false
  const server = startHealthServer(()=>ready,0,'127.0.0.1')
  t.after(()=>server.close())
  await once(server,'listening')
  const url = 'http://127.0.0.1:'+server.address().port
  assert.equal((await fetch(url)).status,503)
  ready = true
  for (const path of ['/','/healthz']) {
    const res = await fetch(url+path)
    assert.equal(res.status,200)
    assert.equal(await res.text(),'Discord bot connected')
    assert.equal(res.headers.get('cache-control'),'no-store')
    assert.equal((await fetch(url+path,{method:'HEAD'})).status,200)
  }
  assert.equal((await fetch(url+'/.env')).status,404)
  ready = false
  assert.equal((await fetch(url+'/healthz')).status,503)
})
