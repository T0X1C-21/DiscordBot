const test = require('node:test')
const assert = require('node:assert/strict')
const {parse,source,actions} = require('./commands')

for (const action of actions) test(action+' works in text and speech',()=>{
  const args = action === 'play' ? ' Yellow by Coldplay' : ''
  const expected = {action,query:args.trim()}
  assert.deepEqual(parse('!'+action+args),expected)
  assert.deepEqual(parse('DJ, '+action.replace('listenoff','listen off')+args+'.',true),expected)
})
test('speech needs a wake word and an explicit command',()=>{
  for (const text of ['play Yellow','DJ stop talking','DJ, delete','deejay unrelated'])
    assert.equal(parse(text,true),undefined)
  assert.equal(parse('D.J., play this music: Yellow!',true).query,'Yellow')
})
test('Spotify matches by song and artist',async()=>{
  const mock = async()=>({ok:true,text:async()=>'<title>Yellow - Coldplay | Spotify</title>'})
  assert.equal(await source('https://open.spotify.com/track/123?si=test',mock),'ytsearch1:Yellow - Coldplay audio')
  await assert.rejects(source('https://open.spotify.com/album/123',mock))
})
test('restrict direct inputs to supported music hosts',async()=>{
  for(const url of ['file:///etc/passwd','http://localhost','https://youtube.com.example.org/x','https://youtube.com@localhost/'])
    await assert.rejects(source(url))
  for(const url of ['https://youtu.be/abc','https://soundcloud.com/a/b','https://artist.bandcamp.com/track/a'])
    assert.equal(await source(url),url)
  assert.equal(await source('a song'),'ytsearch1:a song')
})
