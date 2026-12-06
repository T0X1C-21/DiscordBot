const {execFile} = require('node:child_process')
const {promisify} = require('node:util')
const run = promisify(execFile)

const languages = {
  telugu:['telugu','telegu','telgu','తెలుగు'], hindi:['hindi','हिंदी','हिन्दी'],
  tamil:['tamil','தமிழ்'], kannada:['kannada','ಕನ್ನಡ'], malayalam:['malayalam','മലയാളം'],
  punjabi:['punjabi','panjabi','ਪੰਜਾਬੀ'], bengali:['bengali','bangla','বাংলা'],
  marathi:['marathi','मराठी'], gujarati:['gujarati','ગુજરાતી'], english:['english'],
  urdu:['urdu'], odia:['odia','oriya'], bhojpuri:['bhojpuri'], spanish:['spanish'],
  korean:['korean'], japanese:['japanese'], french:['french']
}
const versions = {
  acoustic:['acoustic','unplugged'], live:['live'], remix:['remix','remixed'],
  instrumental:['instrumental'], karaoke:['karaoke'], cover:['cover'],
  lofi:['lofi','lo fi'], slowed:['slowed'], original:['original']
}
const words = s=>s.toLowerCase().normalize('NFKC').replace(/[^\p{L}\p{M}\p{N}]+/gu,' ').trim()
const has = (s,term)=>(' '+s+' ').includes(' '+term+' ')
const groups = {...languages,...versions}
const aliases = Object.entries(groups).flatMap(([key,list])=>list.map(alias=>[alias,key]))
  .sort((a,b)=>b[0].length-a[0].length)

function filters(query) {
  if (/^[a-z][\w+.-]*:/i.test(query)) return
  let title = words(query)
  const tags = []
  while (title) {
    const tail = title.replace(/ (?:song|version|language|track)$/,'')
    const match = aliases.find(([alias])=>tail.endsWith(' '+alias))
    if (!match) break
    const [alias,key] = match
    const rest = tail.slice(0,-alias.length).trim().replace(/ (?:in|the|in the)$/,'')
    if (!rest || /^(?:by|in|the)$| by$/.test(rest)) break
    tags.unshift(key)
    title = rest
  }
  if (tags.length) return {title,tags:[...new Set(tags)]}
}

function select({title,tags},results) {
  const requested = new Set(tags)
  const terms = [...new Set(title.split(' ').filter(w=>!['by','from','the','song'].includes(w)))]
  const matches = (text,key)=>groups[key].some(alias=>has(text,alias))
  let best, high = -1
  for (const row of results) {
    if (!/^[\w-]{11}$/.test(row.id) || !row.title) continue
    const text = words(row.title)
    if (!tags.every(key=>matches(text,key))) continue
    if (tags.some(k=>languages[k]) && Object.keys(languages).some(k=>!requested.has(k) && matches(text,k))) continue
    if (Object.keys(versions).some(k=>k!=='original' && !requested.has(k) && matches(text,k) && !matches(title,k))) continue
    if (['reaction','tutorial','shorts','dance practice'].some(k=>has(text,k) && !has(title,k))) continue
    const all = text+' '+words(row.channel || '')
    const hits = terms.filter(t=>has(all,t)).length
    if (!hits || hits < terms.length * 0.6) continue
    const score = hits*5 + (has(text,title)?3:0) + (has(text,'official')?1:0)
    if (score > high) {best=row;high=score}
  }
  return best
}

async function findTrack(python,filter,signal) {
  const search = [filter.title,...filter.tags,'song'].join(' ')
  const {stdout} = await run(python,['-m','yt_dlp','--ignore-config','--flat-playlist',
    '--encoding','utf-8','--print','%(.{id,title,channel})j','--','ytsearch12:'+search],
    {signal,timeout:15000,windowsHide:true})
  return select(filter,stdout.trim().split(/\r?\n/).filter(Boolean).map(s=>JSON.parse(s)))
}
module.exports = {filters,select,findTrack}
