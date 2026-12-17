const http = require('node:http')
const os = require('node:os')
const fs = require('node:fs')
const path = require('node:path')
const {randomBytes, randomUUID} = require('node:crypto')
const {pipeline} = require('node:stream/promises')

function createRoom(folder) {
  const key = '/' + randomBytes(16).toString('hex') + '/'
  const room = require("./room")(key)
  const files = new Map()
  const limit = 200 * 1024 ** 2
  let reserved = 0
  const server = http.createServer(async (req,res) => {
    res.setHeader('Cache-Control','no-store')
    res.setHeader('Referrer-Policy','no-referrer')
    res.setHeader('X-Content-Type-Options','nosniff')
    const reply = (code,body='') => res.writeHead(code).end(body)
    if (!req.url.startsWith(key)) return reply(404)
    const route = req.url.slice(key.length)
    if (route==='signal' || route==='addresses' || route.startsWith('qr/'))
      return room(req,res,route,reply)
    if(route==='direct.js'){
      res.setHeader('Content-Type','application/javascript')
      return reply(200,fs.readFileSync(path.join(__dirname,'direct.js')))
    }
    if (req.method === 'GET') {
      if (!route) {
        res.setHeader('Content-Type','text/html; charset=utf-8')
        return reply(200,fs.readFileSync(path.join(__dirname,'index.html')))
      }
      if (route === 'files') return reply(200,JSON.stringify([...files.values()]))
      const file = files.get(route)
      if (!file) return reply(404)
      res.setHeader('Content-Type','application/octet-stream')
      res.setHeader('Content-Disposition',"attachment; filename*=UTF-8''"+encodeURIComponent(file.name))
      res.setHeader('Content-Length',file.size)
      return pipeline(fs.createReadStream(path.join(folder,file.id)),res).catch(()=>res.destroy())
    }
    if (req.method !== 'POST' || route !== 'upload') return reply(404)
    const size = Number(req.headers['content-length'])
    if (!Number.isSafeInteger(size) || size < 0) return reply(411)
    if (size > limit || reserved + size > 5*limit || files.size >= 500) return reply(413)
    let name
    try { name = decodeURIComponent(req.headers['x-name'] || '') }
    catch { return reply(400) }
    if (!name || name.length > 255 || /[\\/\x00-\x1f]/.test(name) || /^\.+$/.test(name)) return reply(400)
    const id = randomUUID()
    const target = path.join(folder,id)
    reserved += size
    try {
      await pipeline(req,fs.createWriteStream(target,{flags:'wx'}))
      files.set(id,{id,name,size})
      reply(201)
    } catch {
      reserved -= size
      await fs.promises.rm(target,{force:true}).catch(()=>{})
      res.destroy()
    }
  })
  return {server,key}
}
module.exports = createRoom
if (require.main === module) {
  const folder = fs.mkdtempSync(path.join(os.tmpdir(),'airlink-'))
  process.on('exit',()=>fs.rmSync(folder,{recursive:true,force:true}))
  process.on('SIGINT',()=>process.exit())
  const {server,key} = createRoom(folder)
  server.listen(0,'0.0.0.0',()=>{
    console.log('Open the same room on both devices. Use your Wi-Fi address on the phone.')
    for (const net of require('./interfaces')())
      if (net.family === 'IPv4') console.log('http://'+net.address+':'+server.address().port+key)
    if(process.argv.includes('--desktop')){
      const url='http://127.0.0.1:'+server.address().port+key
      const edge=['ProgramFiles(x86)','ProgramFiles','LOCALAPPDATA'].map(k=>path.join(process.env[k]||'', 'Microsoft/Edge/Application/msedge.exe')).find(f=>path.isAbsolute(f)&&fs.existsSync(f))
      if(edge) require('node:child_process').spawn(edge,['--app='+url])
      else console.log('Open the localhost link in your browser.')
    }
    console.log('Ctrl+C closes the room and clears temporary copies.')
  })
}
