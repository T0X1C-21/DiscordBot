require('dotenv').config({quiet:true})
const {Client, GatewayIntentBits:I,ChannelType} = require('discord.js')
const V = require('@discordjs/voice')
const prism = require('prism-media')
const {spawn} = require('node:child_process')
const {pipeline} = require('node:stream')
const {createInterface} = require('node:readline')
const {parse,spoken,help} = require('./commands')
const {takeDownload,prefetch,discard} = require('./music')
const python = process.platform === 'win32' ? '.venv/Scripts/python.exe' : '.venv/bin/python'
const ffmpeg = require('@ffmpeg-installer/ffmpeg').path
const client = new Client({intents:[I.Guilds,I.GuildVoiceStates,I.GuildMessages,I.MessageContent],
  allowedMentions:{parse:[]}})
const sessions = new Map()
const allowed = require('./channel').channelGuard(process.env.DISCORD_TEXT_CHANNEL_ID)
const send = (channel,text) => {
  if (allowed(channel)) return channel.send(text.slice(0,1950)).catch(console.error)
}

let worker
function warmSpeech() {
  if (!worker) {
    const p = spawn(python,['speech.py'],{stdio:['pipe','pipe','inherit']})
    worker = p
    p.pending = []
    p.on('error',console.error)
    p.stdin.on('error',()=>p.kill())
    createInterface({input:p.stdout}).on('line',line=>{
      const callback = p.pending.shift()
      try { callback?.(JSON.parse(line)) } catch (e) { console.error(e) }
    })
    p.on('close',()=>{
      worker = null
      p.pending.forEach(cb=>cb(null))
    })
  }
}

function transcribe(data,done) {
  warmSpeech()
  if (worker.pending.length >= 8) return
  worker.pending.push(done)
  worker.stdin.write(data.toString('base64')+'\n')
}

function listen(s,id) {
  const member = s.channel.members.get(id)
  const consent = s.users.get(id)
  if (!member || !consent || s.active.has(id)) return
  s.active.add(id)
  const input = s.conn.receiver.subscribe(id,{end:{behavior:V.EndBehaviorType.AfterSilence,duration:420}})
  const decoder = new prism.opus.Decoder({rate:48000,channels:2,frameSize:960})
  const chunks = []
  let bytes = 0
  decoder.on('data',chunk=>{
    bytes += chunk.length
    if (bytes > 192000*12) input.destroy()
    else chunks.push(chunk)
  })
  const valid = ()=> sessions.get(s.channel.guild.id) === s && s.users.get(id) === consent &&
    s.channel.members.has(id)
  pipeline(input,decoder,err=>{
    s.active.delete(id)
    if (err || bytes < 48000 || !valid()) return
    transcribe(Buffer.concat(chunks),line=>{
      if (!valid()) return
      if (line === null) return s.say('Speech recognition unavailable. Check the host console.')
      const cmd = spoken(line,consent)
      if (cmd) execute(member,s.text,cmd)
    })
  })
}

function finish(s,job,failed=false) {
  if (!job || job !== s.current) return
  s.current = null
  clearTimeout(job.timer)
  for (const p of job.children) p.kill()
  s.player.stop(true)
  if (failed) s.say(job.music?.failure || 'Could not play '+job.query+'. Try another track or check the host console.')
  next(s)
}

function next(s) {
  if (s.current || !s.queue.length) return
  const job = s.current = {query:s.queue.shift(),children:[]}
  job.timer = setTimeout(()=>finish(s,job,true),60000)
  try {
    const run = (exe,args)=>{
      const p = spawn(exe,args,{stdio:['pipe','pipe','inherit'],windowsHide:true})
      job.children.push(p)
      p.on('error',()=>finish(s,job,true))
      p.on('exit',code=>{if(code) finish(s,job,true)})
      p.stdin.on('error',()=>{})
      return p
    }
    const music = takeDownload(s,job.query)
    job.music = music
    job.children.push(music)
    prefetch(s)
    const encoder = run(ffmpeg,['-loglevel','error','-i','pipe:0','-vn','-ar','48000',
      '-ac','2','-c:a','libopus','-b:a','160k','-f','opus','pipe:1'])
    music.stdout.pipe(encoder.stdin)
    s.player.play(V.createAudioResource(encoder.stdout,{inputType:V.StreamType.OggOpus,metadata:job}))
  } catch (e) {
    console.error(e.message)
    finish(s,job,true)
  }
}

function close(s) {
  if (!sessions.delete(s.channel.guild.id)) return
  s.queue.length = 0
  discard(s)
  finish(s,s.current)
  if (s.conn.state.status !== V.VoiceConnectionStatus.Destroyed) s.conn.destroy()
}

function connect(channel,text) {
  const conn = V.joinVoiceChannel({channelId:channel.id,guildId:channel.guild.id,
    adapterCreator:channel.guild.voiceAdapterCreator,selfDeaf:false})
  const player = V.createAudioPlayer()
  const s = {channel,text,conn,player,users:new Map(),active:new Set(),queue:[],say:t=>send(text,t)}
  sessions.set(channel.guild.id,s)
  conn.subscribe(player)
  conn.receiver.speaking.on('start',id=>listen(s,id))
  conn.on('error',err=>{
    console.error(err)
    if (!s.warned) s.say('Discord voice connection error. Try !leave and reconnect with !play.')
    s.warned = true
  })
  conn.on(V.VoiceConnectionStatus.Disconnected,()=>close(s))
  V.entersState(conn,V.VoiceConnectionStatus.Ready,20000).catch(()=>{
    if (sessions.get(channel.guild.id) === s) {
      s.say('Voice connection failed. Check permissions and network.')
      close(s)
    }
  })
  player.on('error',err=>finish(s,err.resource.metadata,true))
  player.on(V.AudioPlayerStatus.Idle,old=>finish(s,old.resource?.metadata))
  player.on(V.AudioPlayerStatus.Playing,(old,state)=>{
    if (old.status === V.AudioPlayerStatus.Buffering) {
      clearTimeout(state.resource.metadata.timer)
      const job = state.resource.metadata
      s.say('Playing • '+(job.music.title || job.query))
    }
  })
  return s
}

function execute(member,text,{action,query}) {
  const say = t=>send(text,t)
  if (action === 'help') return say(help)
  const channel = member.voice.channel
  if (channel?.type !== ChannelType.GuildVoice) return say('Join a regular voice channel first.')
  let s = sessions.get(member.guild.id)
  if (s && s.channel.id !== channel.id) return say('Join my voice channel to control playback.')
  if (action === 'play' && (!query || query.length > 400)) return say('Use !play with a song name or link (up to 400 characters).')
  if (!s) {
    if (!['play','join'].includes(action)) return say('Use !join or !play first.')
    if (!channel.joinable || !channel.speakable) return say('I need Connect and Speak permissions.')
    s = connect(channel,text)
  }
  switch (action) {
    case 'status': {
      const bot = member.guild.members.me.voice
      const state = s.player.state
      const link = s.conn.state
      const packets = link.networking?.state?.connectionData?.packetsPlayed
      return say([
        'Voice: '+link.status+' • Player: '+state.status,
        'Audio read: '+Math.floor((state.resource?.playbackDuration ?? 0)/1000)+'s • Outgoing packets: '+(packets ?? 'unknown'),
        'Bot muted: '+(bot.mute ? 'yes' : 'no')+' • You are deafened: '+(member.voice.deaf ? 'yes' : 'no'),
        'Speak permission: '+(s.channel.speakable ? 'yes' : 'no'),
        'If silent, check my local mute and User Volume in Discord.'
      ].join('\n'))
    }
    case 'join':
      warmSpeech()
      s.users.set(member.id,{})
      return say('Your speech is processed on the bot host for “DJ” commands. Use !listenoff to opt out or disconnect from voice.')
    case 'listenoff':
      s.users.delete(member.id)
      return say('Voice commands disabled for you.')
    case 'play':
      if (s.queue.length >= 50) return say('Queue full.')
      s.queue.push(query)
      if (s.current) {
        say('Queued • '+query)
        prefetch(s)
      } else say('Loading • '+query)
      return next(s)
    case 'pause': return say(s.player.pause()?'Paused.':'Nothing playing.')
    case 'resume': return say(s.player.unpause()?'Resumed.':'Nothing paused.')
    case 'stop': s.queue.length = 0; discard(s); finish(s,s.current); return say('Stopped and cleared the queue.')
    case 'skip': finish(s,s.current); return say('Skipped.')
    case 'queue': return say([s.current?.query,...s.queue].filter(Boolean).map((q,i)=>i+'. '+q).join('\n') || 'Queue empty.')
    case 'leave': close(s); return say('Disconnected.')
  }
}

client.on('voiceStateUpdate',(before,after)=>{
  const s = sessions.get(before.guild.id)
  if (!s || before.channelId !== s.channel.id || after.channelId === before.channelId) return
  s.users.delete(before.id)
  if (before.id === client.user.id || !s.channel.members.some(m=>!m.user.bot)) close(s)
})
client.on('messageCreate',m=>{
  if (!m.guild || !m.member || m.author.bot || !allowed(m.channel)) return
  const cmd = parse(m.content)
  if (cmd) execute(m.member,m.channel,cmd)
})
let channelReady = false
client.once('clientReady',async()=>{
  const channel = await client.channels.fetch(process.env.DISCORD_TEXT_CHANNEL_ID).catch(()=>null)
  if (!allowed(channel) || channel.type !== ChannelType.GuildText ||
      !channel.permissionsFor(client.user)?.has(['ViewChannel','SendMessages'])) {
    console.error('Configured text channel is inaccessible. Check its ID and View Channel / Send Messages permissions.')
    client.destroy()
    process.exit(1)
  }
  channelReady = true
  console.log('Ready as '+client.user.tag+' in #'+channel.name)
})
if (!process.env.DISCORD_TOKEN) throw Error('Set DISCORD_TOKEN in .env first.')
const web = require('./health').startHealthServer(()=>channelReady && client.isReady(),
  Number(process.env.PORT || 3000),process.env.RENDER || process.env.PORT ? '0.0.0.0' : '127.0.0.1')
process.once('SIGTERM',()=>{
  channelReady = false
  web.close()
  for (const s of sessions.values()) close(s)
  worker?.kill()
  client.destroy()
})
client.login(process.env.DISCORD_TOKEN).catch(()=>{console.error('Login failed. Check token and intents.');process.exit(1)})
