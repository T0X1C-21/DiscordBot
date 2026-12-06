const test = require('node:test')
const assert = require('node:assert/strict')
const {parse} = require('./commands')
const {filters,select} = require('./filters')
const row = title=>({id:'4_eEgJhsBMo',title})

test('spoken and typed language filters agree',()=>{
  for (const cmd of [parse('DJ, play, Naatu Naatu Telugu song.',true),parse('!play Naatu Naatu in Telugu')])
    assert.deepEqual(filters(cmd.query),{title:'naatu naatu',tags:['telugu']})
})
test('choose the requested language over wrong or ambiguous results',()=>{
  const f = filters('Naatu Naatu Telegu song')
  const bad = ['Naatu Naatu Hindi','Naatu Naatu','Naatu Naatu Telugu Tamil',
    'Naatu Naatu Telugu cover','Naatu Naatu Telugu reaction','Different Telugu song'].map(row)
  assert.equal(select(f,bad),undefined)
  const right = row('Naatu Naatu (తెలుగు) | RRR')
  assert.equal(select(f,[...bad,right]),right)
})
test('apply language and version together',()=>{
  const f = filters('Kesariya Hindi acoustic version')
  const right = row('Kesariya unplugged Hindi')
  assert.equal(select(f,[row('Kesariya Hindi'),row('Kesariya Tamil Acoustic'),right]),right)
})
test('keep ordinary queries and direct links on the normal path',()=>{
  for (const q of ['English Summer Rain','Yellow by Coldplay','https://youtu.be/telugu','Live and Let Die'])
    assert.equal(filters(q),undefined)
})
