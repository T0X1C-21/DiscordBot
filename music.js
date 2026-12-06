const {spawn} = require('node:child_process')
const {PassThrough} = require('node:stream')
const {mkdtempSync,rm} = require('node:fs')
const {join} = require('node:path')
const {tmpdir} = require('node:os')
const {source} = require('./commands')
const {filters,findTrack} = require('./filters')
const python = require('node:path').resolve(process.platform === 'win32' ? '.venv/Scripts/python.exe' : '.venv/bin/python')

function download(query) {
  const stdout = new PassThrough({highWaterMark:128*1024})
  let child, stopped = false
  const search = new AbortController()
  const handle = {stdout,kill(){
    stopped = true
    search.abort()
    child?.kill()
    stdout.destroy()
  }}
  function start(target,fast) {
    if (stopped) return
    const dir = mkdtempSync(join(tmpdir(),'discord-music-'))
    const args = ['-m','yt_dlp','--ignore-config','--no-playlist','--quiet','--js-runtimes','node']
    if (fast) args.push('--extractor-args','youtube:player_client=visionos',
      '--retries','1','--fragment-retries','1','--socket-timeout','6')
    args.push('-f',fast ? 'bestaudio[protocol^=m3u8]' : 'bestaudio/best','-o','-','--',target)
    child = spawn(python,args,{cwd:dir,stdio:['ignore','pipe','inherit'],windowsHide:true})
    let received = false
    child.on('error',err=>console.error(err.message))
    child.stdout.once('data',()=>{received=true})
    child.stdout.pipe(stdout,{end:false})
    child.once('close',()=>{
      rm(dir,{recursive:true,force:true,maxRetries:3},err=>{if(err) console.warn(err.message)})
      if (stopped) return
      if (!received && fast) start(target,false)
      else stdout.end()
    })
  }
  async function resolve() {
    const filter = filters(query)
    if (!filter) return source(query)
    const match = await findTrack(python,filter,search.signal)
    if (!match) {
      handle.failure = 'No matching title for “'+query+'”. Try fewer filters or paste a track link.'
      return
    }
    handle.title = match.title
    return 'https://www.youtube.com/watch?v='+match.id
  }
  resolve().then(target=>{
    if (!target) return stdout.end()
    start(target,/^(ytsearch1:|https:\/\/(?:(?:www|music|m)\.)?(youtube\.com|youtu\.be)\/)/i.test(target))
  }).catch(err=>{if (!stopped) {console.warn(err.message);stdout.end()}})
  return handle
}

function discard(s) {
  s.prepared?.kill()
  s.prepared = null
}

function prefetch(s) {
  if (process.env.LOW_MEMORY === 'true') return
  if (!s.prepared && s.queue.length && s.current) {
    s.prepared = download(s.queue[0])
    s.prepared.started = Date.now()
  }
}

function takeDownload(s,query) {
  if (s.prepared && Date.now()-s.prepared.started > 8*60*1000) discard(s)
  const item = s.prepared
  s.prepared = null
  return item || download(query)
}
module.exports = {takeDownload,prefetch,discard}
