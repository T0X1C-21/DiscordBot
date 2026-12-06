const express = require('express')

function startHealthServer(isReady,port=Number(process.env.PORT || 3000),host='0.0.0.0') {
  const app = express()
  app.disable('x-powered-by')
  app.get(['/', '/healthz'], (req,res)=>{
    const ready = isReady()
    res.set('Cache-Control','no-store').status(ready ? 200 : 503)
      .type('text').send(ready ? 'Discord bot connected' : 'Discord bot unavailable')
  })
  const server = app.listen(port,host)
  server.on('listening',()=>console.log('Health server listening on port '+server.address().port))
  return server
}
module.exports = {startHealthServer}
