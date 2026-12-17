const QR = require('./qr')

function qrSvg(url) {
  const code = new QR(-1,1)
  code.addData(url)
  code.make()
  const n = code.getModuleCount()
  let svg = '<svg xmlns="http://www.w3.org/2000/svg" viewBox="-4 -4 '+(n+8)+' '+(n+8)+'" shape-rendering="crispEdges"><rect x="-4" y="-4" width="100%" height="100%" fill="white"/>'
  for(let y=0;y<n;y++) for(let x=0;x<n;x++)
    if(code.isDark(y,x)) svg+='<rect x="'+x+'" y="'+y+'" width="1" height="1"/>'
  return svg+'</svg>'
}

module.exports = function room(key){
  const peers = new Map()
  const addresses = require('./interfaces')()
    .filter(n=>n.family==='IPv4' && !n.internal).map(n=>n.address)
  return async function handle(req,res,route,reply){
    if(route==='addresses') return reply(200,JSON.stringify(addresses))
    if(route.startsWith('qr/')){
      const ip=addresses[Number(route.slice(3))]
      if(!ip) return reply(404)
      res.setHeader('Content-Type','image/svg+xml')
      return reply(200,qrSvg('http://'+ip+':'+req.socket.localPort+key))
    }
    if(req.method!=='POST' || !Number.isInteger(Number(req.headers['content-length'])) ||
       Number(req.headers['content-length'])>65536) return reply(400)
    try{
      let body=''
      req.setEncoding('utf8')
      for await(const chunk of req) body+=chunk
      const {id,to,sdp}=JSON.parse(body)
      if(!/^[a-f0-9]{16}$/.test(String(id)) || typeof id!=='string') return reply(400)
      for(const [who,p] of peers) if(Date.now()-p.time>30000) peers.delete(who)
      if(!peers.has(id) && peers.size>=12) return reply(429)
      const peer=peers.get(id)||{queue:[]}
      peer.time=Date.now()
      peers.set(id,peer)
      if(to){
        const dest=peers.get(to)
        if(!dest || dest.queue.length>=16) return reply(409)
        dest.queue.push({from:id,sdp})
        return reply(200)
      }
      reply(200,JSON.stringify({ids:[...peers.keys()],messages:peer.queue.splice(0)}))
    }catch{reply(400)}
  }
}
