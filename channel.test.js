const test = require('node:test')
const assert = require('node:assert/strict')
const {channelGuard} = require('./channel')
const id = '1234567890123456789'
test('missing or multiple channel IDs fail closed',()=>{
  for(const value of [undefined,'','#music',id+','+id]) assert.throws(()=>channelGuard(value))
})
test('only the configured server channel can receive commands and replies',()=>{
  const allowed = channelGuard(id)
  assert.equal(allowed({id,guildId:'1'}),true)
  assert.equal(allowed({id:'1234567890123456788',guildId:'1'}),false)
  assert.equal(allowed({id,guildId:'1',isThread:()=>true}),false)
  assert.equal(allowed({id}),false)
})
