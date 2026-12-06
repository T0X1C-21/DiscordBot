const actions = ['help','join','listenoff','play','pause','resume','skip','queue','stop','leave','status']
const help = actions.map(a => '!' + a + (a === 'play' ? ' <song or link>' : '')).join(' • ') +
  '\nIn voice, say “DJ” followed by any command, e.g. “DJ, play Yellow by Coldplay”.'

function parse(input, voice = false) {
  let line = input.trim()
  if (voice) {
    if (!/^d\.?\s*j\b/i.test(line)) return
    line = line.replace(/^d\.?\s*j\b[.,:!\s-]*/i,'').replace(/[.!?]+$/,'')
      .replace(/^listen off$/i,'listenoff')
      .replace(/^play this (?:music|song)[,:]?\s+(.+)/i,'play $1')
  } else {
    if (!line.startsWith('!')) return
    line = line.slice(1)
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
module.exports = {parse,source,help,actions}
