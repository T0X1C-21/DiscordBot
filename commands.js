const actions = ['help','join','listenoff','play','pause','resume','skip','queue','stop','leave','status']
const help = actions.map(a => '!' + a + (a === 'play' ? ' <song or link>' : '')).join(' • ') +
  '\nSay “DJ” followed by a command. Try “DJ, play Naatu Naatu Telugu song” or “!play Yellow acoustic”.'

const wake = /^(?:(?:hey|okay|ok|hi)[,!\s.-]+)?(?:d\.?[\s-]*j|dee[\s-]*jay)\b[.,:!?\s-]*/i
function parse(input, voice = false) {
  let line = input.trim()
  if (voice) {
    if (!wake.test(line)) return
    line = line.replace(wake,'').replace(/[.,!?]+$/,'').trim()
      .replace(/^(?:(?:can|could|would) you\s+)?(?:(?:please|kindly)[,\s]+)?/i,'')
      .replace(/,?\s+please$/i,'')
      .replace(/^(?:next|skip)(?: (?:song|track|this song))?$/i,'skip')
      .replace(/^(?:continue|unpause|resume)(?: (?:the )?(?:music|song))?$/i,'resume')
      .replace(/^(pause|stop) (?:the )?(?:music|song|playback)$/i,'$1')
      .replace(/^(?:show (?:the )?queue|cue|q)$/i,'queue')
      .replace(/^play[,:]\s*/i,'play ')
      .replace(/^listen off$/i,'listenoff')
      .replace(/^play (?:this|the) (?:music|song)[,:]?\s+(.+)/i,'play $1')
      .replace(/^(play .+?),\s+by\s+/i,'$1 by ')
  } else {
    if (!line.startsWith('!')) return
    line = line.slice(1).replace(/^listen off$/i,'listenoff')
  }
  const [word,...args] = line.split(/\s+/)
  const action = word.toLowerCase()
  if (actions.includes(action) && (action === 'play' || !args.length))
    return {action, query: args.join(' ')}
}

async function source(q, request = fetch) {
  const search = title => 'ytsearch1:' + title
  if (!/^[a-z][\w+.-]*:/i.test(q)) return search(q)
  const url = new URL(q)
  if (url.protocol !== 'https:' || url.username || url.password || url.port)
    throw Error('Use a public HTTPS track link.')
  if (url.hostname === 'open.spotify.com') {
    const id = url.pathname.match(/^\/(?:intl-[\w-]+\/)?track\/([a-zA-Z0-9]+)\/?$/)?.[1]
    if (!id) throw Error('Use a Spotify track, not a playlist or album.')
    const r = await request('https://open.spotify.com/embed/track/' + id, {signal:AbortSignal.timeout(10000)})
    if (!r.ok) throw Error('Spotify lookup failed.')
    const title = (await r.text()).match(/<title[^>]*>([^<]+?)\s*\| Spotify<\/title>/i)?.[1]
      ?.replaceAll('&amp;', '&').replaceAll('&#x27;', "'").replaceAll('&quot;', '"')
    if (!title) throw Error('Missing Spotify title.')
    return search(title + ' audio')
  }
  if (!/^(?:(?:www|music|m)\.)?(?:youtube\.com|youtu\.be|soundcloud\.com|bandcamp\.com)$/.test(url.hostname)
      && !/^[\w-]+\.bandcamp\.com$/.test(url.hostname))
    throw Error('Unsupported music site.')
  return url.href
}
// Keep the wake window local to the opted-in speaker, including across brief pauses.
function spoken(input,state,now=Date.now()) {
  let line = input.trim()
  if (!line) return
  if (!wake.test(line) && now < state.until) line = state.prefix + line
  state.until = 0
  if (!wake.test(line)) return
  const tail = line.replace(wake,'').replace(/[.,!?]+$/,'').trim()
  if (!tail || /^(?:please )?play(?: this (?:music|song))?$/i.test(tail)) {
    state.prefix = tail ? 'DJ play ' : 'DJ '
    state.until = now + 2200
    return
  }
  return parse(line,true)
}
module.exports = {parse,source,help,actions,spoken}
