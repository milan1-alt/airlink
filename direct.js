const id = Array.from(crypto.getRandomValues(new Uint8Array(8)),x=>x.toString(16).padStart(2,'0')).join('')
const short = value=>value.slice(0,6).toUpperCase()
const peers=el('peers'), send=el('send'), pause=el('pause')
const connections=new Map()
const wait=ms=>new Promise(resolve=>setTimeout(resolve,ms))
const statusText=text=>el('status').textContent=text
el('mine').textContent='This device · '+short(id)
fetch('addresses').then(r=>r.json()).then(ips=>{
  ips.forEach((ip,i)=>el('ip').add(new Option(ip,i)))
  el('ip').onchange=()=>el('qr').src='qr/'+el('ip').value
  if(ips.length) el('ip').onchange()
  else el('qr').alt='No Wi-Fi address available'
})

async function signal(data){
  const r=await fetch('signal',{method:'POST',body:JSON.stringify({id,...data})})
  if(!r.ok) throw Error('Room unavailable')
  return data.to?null:r.json()
}

async function describe(pc,to,description){
  await pc.setLocalDescription(description)
  for(let i=0;i<100 && pc.iceGatheringState!=='complete';i++) await wait(50)
  await signal({to,sdp:pc.localDescription})
}

function connect(to){
  const pc=new RTCPeerConnection({iceServers:[]})
  connections.set(to,pc)
  pc.onconnectionstatechange=()=>{
    if(['failed','closed'].includes(pc.connectionState) && connections.get(to)===pc){
      connections.delete(to)
      pc.close()
    }
  }
  return pc
}

let busy=false,paused=false
pause.onclick=()=>{
  paused=!paused
  pause.textContent=paused?'Resume':'Pause'
}
function attach(pc,channel,to){
  pc.channel=channel
  channel.binaryType='arraybuffer'
  let parts=[],meta,received=0
  channel.onmessage=({data})=>{
    if(typeof data==='string'){
      if(data==='done' && meta && received===meta.size){
        const link=document.createElement('a')
        link.href=URL.createObjectURL(new Blob(parts))
        link.download=meta.name
        link.textContent='Download '+meta.name+' · from '+short(to)
        el('inbox').prepend(link)
        meta=null
        parts=[]
        channel.send('saved')
        return
      }
      if(data==='saved'){channel.ack?.();return}
      const info=JSON.parse(data)
      if(typeof info.name!=='string'||!Number.isSafeInteger(info.size)||info.size<0||info.size>209715200) return channel.close()
      meta=info
      parts=[]
      received=0
    }else{
      if(!meta || (received+=data.byteLength)>meta.size) return channel.close()
      parts.push(data)
    }
  }
}
async function poll(){
  try{
    const {ids,messages}=await signal({})
    for(const [who,pc] of connections) if(!ids.includes(who)){pc.close();connections.delete(who)}
    for(const who of ids) if(id<who && !connections.has(who)){
      const pc=connect(who)
      attach(pc,pc.createDataChannel('files'),who)
      describe(pc,who,await pc.createOffer()).catch(()=>pc.close())
    }
    for(const {from,sdp} of messages){
      if(sdp.type==='offer'){
        connections.get(from)?.close()
        const pc=connect(from)
        pc.ondatachannel=e=>attach(pc,e.channel,from)
        await pc.setRemoteDescription(sdp)
        describe(pc,from,await pc.createAnswer()).catch(()=>pc.close())
      }else if(sdp.type==='answer') await connections.get(from)?.setRemoteDescription(sdp)
    }
    const current=peers.value
    const ready=ids.filter(who=>connections.get(who)?.channel?.readyState==='open')
    peers.replaceChildren(...ready.map(who=>new Option('Device '+short(who),who)))
    if(!ready.length) peers.add(new Option(ids.length>1?'Connecting…':'Waiting for another device',''))
    if(ready.includes(current)) peers.value=current
    send.disabled=busy||!ready.length
  }catch{send.disabled=true}
  setTimeout(poll,1000)
}
poll()
send.onchange=async()=>{
  const file=send.files[0], to=peers.value
  send.value=''
  if(!file)return
  if(file.size>209715200)return statusText('File exceeds 200 MiB')
  const channel=connections.get(to)?.channel
  busy=send.disabled=peers.disabled=true
  paused=pause.hidden=false
  pause.textContent='Pause'
  let timer
  try{
    channel.send(JSON.stringify({name:file.name,size:file.size}))
    const start=performance.now()
    for(let i=0;i<file.size;i+=16384){
      while(paused||channel.bufferedAmount>524288){
        if(channel.readyState!=='open')throw Error()
        await wait(25)
      }
      const chunk=await file.slice(i,i+16384).arrayBuffer()
      channel.send(chunk)
      const sent=i+chunk.byteLength
      statusText(Math.floor(sent/file.size*100)+'% · '+(sent/1048576*1000/Math.max(1,performance.now()-start)).toFixed(2)+' MiB/s average')
    }
    pause.hidden=true
    await new Promise((resolve,reject)=>{
      channel.ack=resolve
      timer=setTimeout(reject,30000)
      channel.send('done')
    })
    statusText('Delivered to '+short(to)+' · '+file.name)
  }catch{statusText('Delivery unconfirmed. Check the receiving device.')}
  finally{
    clearTimeout(timer)
    if(channel)channel.ack=null
    busy=peers.disabled=false
    pause.hidden=true
  }
}
