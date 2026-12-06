const test = require('node:test')
const assert = require('node:assert/strict')
const {parse,source,actions} = require('./commands')
const {spoken} = require('./commands')
test('Indian English requests preserve song and artist names',()=>{
  for (const [text,query] of [
    ['DJ, play, Kesariya, by Arijit Singh.', 'Kesariya by Arijit Singh'],
    ['Hey DJ, kindly play the song Naatu Naatu from RRR.', 'Naatu Naatu from RRR'],
    ['DJ, play Tum Hi Ho by Arijit Singh.', 'Tum Hi Ho by Arijit Singh'],
    ['DJ, please play Butta Bomma.', 'Butta Bomma']
  ]) assert.deepEqual(spoken(text,{}),{action:'play',query})
  assert.equal(spoken('Please pause the music.',{}),undefined)
  assert.equal(parse('!play The Song Remains the Same').query,'The Song Remains the Same')
})
test('natural speech and common wake word spellings',()=>{
  for (const [text,action] of [['Hey DJ, pause the music!', 'pause'],['Dee Jay, next song','skip'],
    ['OK, D.J., please continue','resume'],['DJ, could you stop the music please?', 'stop'],
    ['DJ, show the queue','queue'],['DJ, listen off','listenoff']])
    assert.equal(spoken(text,{}).action,action)
  assert.equal(spoken('Hey DJ, play Yellow by Coldplay.',{}).query,'Yellow by Coldplay')
  assert.equal(spoken('I told the DJ, skip',{}),undefined)
})
test('short pauses are scoped to one speaker and one command',()=>{
  const user = {}
  assert.equal(spoken('DJ!',user,100),undefined)
  assert.equal(spoken('pause',{},200),undefined)
  assert.equal(spoken('pause',user,300).action,'pause')
  assert.equal(spoken('stop',user,350),undefined)
  spoken('DJ, play.',user,500)
  assert.equal(spoken('Believer by Imagine Dragons.',user,1300).query,'Believer by Imagine Dragons')
  spoken('DJ',user,2000)
  assert.equal(spoken('leave',user,4500),undefined)
})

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
