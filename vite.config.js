import { readFile, writeFile, rename } from 'node:fs/promises'
import { randomUUID } from 'node:crypto'

export default {
  server: {host:'127.0.0.1'},
  plugins: [{
    name: 'edition-locale',
    configureServer(server) {
      let busy = false
      server.middlewares.use('/admin', async (req, res) => {
        const host = req.headers.host
        if (!/^127\.0\.0\.1:\d+$/.test(host) || req.socket.remoteAddress !== '127.0.0.1') {
          return res.writeHead(403).end('Accès local sur 127.0.0.1 uniquement')
        }
        if (req.method === 'GET') {
          res.setHeader('Content-Type','text/html; charset=utf-8')
          return res.end(await readFile('editor.html'))
        }
        if(req.method !== 'POST' || req.headers.origin !== 'http://'+host ||
           req.headers['content-type'] !== 'application/json' || busy) {
          return res.writeHead(403).end('Enregistrement impossible')
        }
        busy = true
        try {
          const chunks = []
          let size = 0
          for await (const chunk of req) {
            size += chunk.length
            if(size > 16000000) throw Error()
            chunks.push(chunk)
          }
          const {index,title,soustitre,photo,original} = JSON.parse(Buffer.concat(chunks))
          const items = JSON.parse(await readFile('archives.json','utf8'))
          if(!Number.isInteger(index) || index < 0 || index > items.length ||
             !title.trim() || typeof soustitre !== 'string' ||
             JSON.stringify(items[index]) !== JSON.stringify(original)) throw Error()
          let img = items[index]?.img
          if(photo){
            if(!photo.startsWith('data:image/webp;base64,')) throw Error()
            const data = Buffer.from(photo.split(',')[1],'base64')
            if(data.toString('ascii',8,12)!=='WEBP') throw Error()
            img = '/'+randomUUID()+'.webp'
            await writeFile('public'+img,data,{flag:'wx'})
          }
          if(!img) throw Error()
          items[index] = {title:title.trim(),img,soustitre}
          await writeFile('archives.json.tmp',JSON.stringify(items,null,2)+'\n')
          await rename('archives.json.tmp','archives.json')
          res.end('OK')
        } catch {
          res.writeHead(400).end('Vérifie la photo et le titre ou recharge si la collection a changé.')
        } finally {busy = false}
      })
    }
  }]
}
