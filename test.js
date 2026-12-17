const test = require('node:test')
const assert = require('node:assert/strict')
const fs = require('node:fs')
const {randomBytes} = require('node:crypto')
test('local room transfers',async t=>{
  const dir = fs.mkdtempSync('./test-')
  const {server,key} = require('./server')(dir)
  await new Promise(resolve=>server.listen(0,'127.0.0.1',resolve))
  t.after(()=>{server.close();fs.rmSync(dir,{recursive:true})})
  const host='http://127.0.0.1:'+server.address().port
  const room=host+key
  const upload=(name,body)=>fetch(room+'upload',{method:'POST',headers:{'X-Name':encodeURIComponent(name)},body})
  assert.equal((await fetch(host+'/files')).status,404)
  assert.equal((await upload('../bad','x')).status,400)
  const page=await (await fetch(room)).text()
  new Function(page.split('<script>')[1].split('</script>')[0])
  const name='notes 🎓.bin'
  const data=randomBytes(1048576)
  assert.equal((await upload(name,data)).status,201)
  assert.equal((await upload(name,'')).status,201)
  const files=await (await fetch(room+'files')).json()
  assert.equal(files.length,2)
  assert.equal(files[0].name,name)
  assert.notEqual(files[0].id,files[1].id)
  assert.equal(files[1].size,0)
  const bytes=await (await fetch(room+files[0].id)).arrayBuffer()
  assert.deepEqual(Buffer.from(bytes),data)
})

test('device discovery, signaling and QR',async t=>{
  const os=require('node:os')
  t.mock.method(os,'networkInterfaces',()=>({wifi:[{family:'IPv4',address:'192.168.1.5'}]}))
  const {server,key}=require('./server')('.')
  await new Promise(resolve=>server.listen(0,'127.0.0.1',resolve))
  t.after(()=>server.close())
  const room='http://127.0.0.1:'+server.address().port+key
  const call=data=>fetch(room+'signal',{method:'POST',body:JSON.stringify(data)})
  const id='a'.repeat(16),to='b'.repeat(16)
  await call({id})
  assert.deepEqual((await (await call({id:to})).json()).ids,[id,to])
  await call({id,to,sdp:'offer'})
  assert.deepEqual((await (await call({id:to})).json()).messages,[{from:id,sdp:'offer'}])
  assert.match(await (await fetch(room+'qr/0')).text(),/^<svg/)
})

test('direct mode pauses, resumes and delivers identical bytes over simulated channels',async()=>{
  const vm=require('node:vm')
  const nodes={}
  const el=k=>nodes[k]??={prepend(link){this.link=link}}
  const ctx=vm.createContext({crypto,el,fetch:()=>new Promise(()=>{}),setTimeout,clearTimeout,performance,Blob,URL,document:{createElement:()=>({})}})
  vm.runInContext(fs.readFileSync('./direct.js','utf8'),ctx)
  const a={readyState:'open',send:data=>b.onmessage({data})}
  const b={send:data=>a.onmessage({data})}
  ctx.a=a
  ctx.b=b
  vm.runInContext("attach({},a,'aaaaaa');attach({},b,'bbbbbb');connections.set('bbbbbb',{channel:a})",ctx)
  el('peers').value='bbbbbb'
  const input=randomBytes(262144)
  el('send').files=[new File([input],'photo.bin')]
  const transfer=el('send').onchange()
  el('pause').onclick()
  await new Promise(r=>setTimeout(r,60))
  assert.equal(el('inbox').link,undefined)
  el('pause').onclick()
  await transfer
  const url=el('inbox').link.href
  assert.deepEqual(Buffer.from(await (await fetch(url)).arrayBuffer()),input)
  URL.revokeObjectURL(url)
})
