import items from './archives.json'

const $ = selector => document.querySelector(selector)
const canvas = $('#canvas'), reader = $('#reader')
const mobile = matchMedia('(max-width:740px)')
const reduced = matchMedia('(prefers-reduced-motion: reduce)')
const wrap = (n, size) => ((n % size) + size) % size
const count = items.length
let active = 0, x = 0, y = 0, frame, origin

function pictures(parent, action) {
  return items.map(({img, title}, i) => {
    const button = document.createElement('button')
    const photo = new Image()
    photo.src = img
    photo.alt = title
    photo.draggable = false
    button.append(photo)
    button.onclick = () => action(i, button)
    parent.append(button)
    return button
  })
}

const tiles = pictures(canvas, open)
const thumbs = pictures($('#strip'), select)
const slides = pictures($('#film'), i => i === active ? close() : select(i))

// Une cellule par pièce, décalée dans les deux axes pour casser les alignements.
const offsets = [[.38,.67],[.17,.82],[.8,.61],[.36,.06],
  [.55,.75],[.69,.47],[.2,.92],[.13,.14],
  [.05,.71],[.32,.1],[.55,.29],[.57,.79],
  [.63,.78],[.91,.56],[.09,.5],[.35,.17]]
const phoneOffsets = [[.43,.68],[.55,.95],[.34,.46],
  [.56,.38],[.47,.86],[.27,.17],
  [.34,.31],[.6,.6],[.51,.94],
  [.57,.92],[.42,.45],[.28,.72],
  [.32,.58],[.62,.26],[.41,.4],
  [.55,.5]]
// Le plan de projection se trouve à 1000 px de la caméra (perspective CSS).
const depths = [1,.68,.98,.56,1,.61,.89,.54,.74,1,.58,.96,.53,.9,.72,1]
let lookX=0, lookY=0, targetX=0, targetY=0, lookFrame

// La caméra avance dans une boucle. Les photos disparaissent avant de
// franchir le plan proche et reviennent progressivement au fond.
let travel=0, destination=0, zoomFrame
const near=.36, far=1.92
function smooth(t){
  t=Math.min(1,Math.max(0,t))
  return t*t*(3-2*t)
}
let lastZoom
function zoom(now){
  const dt = lastZoom ? Math.min(32,now-lastZoom) : 16
  lastZoom=now
  const gap = destination-travel
  const step = Math.min(dt*.00082, Math.abs(gap)*(1-Math.exp(-dt/112)))
  travel += Math.sign(gap)*step
  if(Math.abs(destination-travel)<.0005) travel=destination
  layout()
  if(travel===destination) lastZoom=null
  zoomFrame = travel===destination ? null : requestAnimationFrame(zoom)
}
function advance(amount){
  destination = travel+Math.max(-.29,Math.min(.29,destination+amount-travel))
  if(!zoomFrame) zoomFrame=requestAnimationFrame(zoom)
}
function stopCamera(){
  cancelAnimationFrame(frame)
  cancelAnimationFrame(zoomFrame)
  cancelAnimationFrame(lookFrame)
  zoomFrame=lookFrame=null
  lastZoom=null
  destination=travel
}
function layout(){
  const cols = mobile.matches ? 3 : 4
  const w = innerWidth * (mobile.matches ? .41 : .28)
  const h = innerHeight * (mobile.matches ? .28 : .395)
  const width = w * cols, height = h * Math.ceil(count / cols)
  const positions = mobile.matches ? phoneOffsets : offsets
  tiles.forEach((tile,i) => {
    const [dx,dy] = positions[i % positions.length]
    const depth = depths[i % depths.length]
    const initial = 1/(depth*1.14)
    const distance = near + wrap(initial-near-travel,far-near)
    const scale = 1/distance
    const z = 1000 * (1-distance)
    const speed = reduced.matches ? 1 : Math.min(scale,1.42)
    const planeX = ((i%cols+dx)*w-innerWidth/2)*initial
    const planeY = ((Math.floor(i/cols)+dy)*h-innerHeight/2)*initial
    const spanX = Math.max(width,innerWidth+w*scale*(mobile.matches ? .56 : .35))
    const spanY = Math.max(height,innerHeight+h*scale*.54)
    const left = wrap(planeX*scale+x*speed+lookX*(1-speed)+spanX/2,spanX)-spanX/2
    const top = wrap(planeY*scale+y*speed+lookY*(1-speed)+spanY/2,spanY)-spanY/2
    // La transparence atteint zéro avant le retour de la photo au fond.
    const edgeX = (spanX/2-Math.abs(left))/(w*scale*.42)
    const halfPhoto = h*scale*.26
    const visibleY = Math.min(spanY/2,innerHeight/2+halfPhoto)-Math.abs(top)
    const edgeY = visibleY/(halfPhoto+innerHeight*(top<0 ? .135 : .065))
    const alpha = smooth((distance-near)/.47)*smooth((far-distance)/1.02)
      * smooth(Math.min(edgeX,edgeY))
    tile.style.pointerEvents = alpha<.08 ? 'none' : ''
    tile.style.transform = `translate3d(${left/scale}px,${top/scale}px,${z}px)`
    tile.style.width = w * (mobile.matches ? .54 : .33) + 'px'
    tile.style.setProperty('--limit',h * .52+'px')
    tile.style.setProperty('--alpha',alpha)
    tile.tabIndex = alpha>.08 && Math.abs(left)<innerWidth/2 && Math.abs(top)<innerHeight/2 ? 0 : -1
  })
}
layout()
window.addEventListener('resize',layout)

function followPointer(){
  lookX += (targetX-lookX)*.12
  lookY += (targetY-lookY)*.12
  layout()
  lookFrame = Math.hypot(targetX-lookX,targetY-lookY)>.2
    ? requestAnimationFrame(followPointer) : null
}
canvas.addEventListener('pointermove',e=>{
  if(e.pointerType!=='mouse' || e.buttons || reduced.matches) return
  targetX = (e.clientX-innerWidth/2)*.095
  targetY = (e.clientY-innerHeight/2)*.095
  if(!lookFrame) lookFrame=requestAnimationFrame(followPointer)
})

// Histogramme réduit avec un poids plus fort au centre de la photo.
const colors = new Map()
async function updateHalo(index){
  const img = slides[index].firstChild
  try {
    if(!colors.has(index)){
      await img.decode()
      const sample = document.createElement('canvas')
      sample.width=sample.height=40
      const ctx=sample.getContext('2d')
      ctx.drawImage(img,0,0,40,40)
      const pixels=ctx.getImageData(0,0,40,40).data
      const bins=new Map()
      let best
      for(let n=0;n<1600;n++){
        const [r,g,b,a]=pixels.subarray(n*4,n*4+4)
        if(a<128 || Math.min(r,g,b)>235) continue
        const key=(r>>5)*64+(g>>5)*8+(b>>5)
        const bin=bins.get(key) || {score:0,r:0,g:0,b:0,total:0}
        const chroma=Math.max(r,g,b)-Math.min(r,g,b)
        const radius=Math.hypot(n%40-19.5,Math.floor(n/40)-19.5)
        bin.score+=(1+chroma/24)*(radius<14?3:1)
        bin.r+=r; bin.g+=g; bin.b+=b; bin.total++
        bins.set(key,bin)
        if(!best || bin.score>best.score) best=bin
      }
      const rgb=best ? [best.r,best.g,best.b].map(v=>Math.round(v/best.total)) : [150,150,150]
      colors.set(index,rgb.join(' '))
    }
    if(index===active) $('#film').style.setProperty('--tone',colors.get(index))
  } catch {
    if(index===active) $('#film').style.removeProperty('--tone')
  }
}

function select(index){
  active = wrap(index,count)
  updateHalo(active)
  const item = items[active]
  $('h2').textContent = item.title
  $('article p').textContent = item.soustitre
  const caption = $('article')
  caption.scrollTop = 0
  if(!reduced.matches){
    Array.from(caption.children).forEach((line,i)=>{
      line.getAnimations().forEach(animation=>animation.cancel())
      line.animate([{opacity:0,translate:'0 7px'},{opacity:1,translate:'0 0'}],{
        duration:480,delay:i*55,easing:'cubic-bezier(.22,.7,.25,1)',fill:'backwards'
      })
    })
  }
  const half = Math.floor(count/2)
  thumbs.forEach((thumb,i)=>{
    const delta=wrap(i-active+half,count)-half
    thumb.style.transform = `translateX(calc(${delta} * var(--thumb)))`
    thumb.style.visibility = Math.abs(delta)>4 ? 'hidden' : ''
    thumb.toggleAttribute('aria-current',delta===0)
    thumb.tabIndex = delta===0 ? 0 : -1
    slides[i].hidden = delta!==0
  })
}
function mode(reading){
  canvas.hidden = $('h1').hidden = reading
  reader.hidden = !reading
  $('#close').hidden=!reading
}
function open(i,button){
  stopCamera()
  const animate = !reduced.matches && button===tiles[i]
  const heading = animate && $('h1').cloneNode(true)
  const boxes = animate && tiles.map(tile=>tile.getBoundingClientRect())
  origin = button
  mode(true)
  select(i)
  $('#close').focus({preventScroll:true,focusVisible:false})
  if(!animate) return

  heading.setAttribute('aria-hidden','true')
  reader.append(heading)
  const fade = heading.animate([{opacity:1},{opacity:0}],{duration:720,fill:'forwards'})
  fade.onfinish = () => heading.remove()

  // Les miniatures rejoignent la bande du bas depuis leurs positions dans l’espace.
  const timing = {duration:780,easing:'cubic-bezier(.22,.74,.24,1)'}
  thumbs.forEach((thumb,j)=>{
    if(thumb.style.visibility==='hidden') return
    const from=boxes[j], to=thumb.getBoundingClientRect()
    if(!thumb.firstChild.clientWidth) return
    const dx=from.x+from.width/2-to.x-to.width/2
    const dy=from.y+from.height/2-to.y-to.height/2
    thumb.firstChild.animate([
      {transform:`translate(${dx}px,${dy}px) scale(${from.width/thumb.firstChild.clientWidth})`},
      {transform:'none'}
    ],timing)
  })
  const photo=slides[i].firstChild
  const from=boxes[i], to=photo.getBoundingClientRect()
  const size=Math.max(from.width/to.width,from.height/to.height)
  const dx=from.x+from.width/2-to.x-to.width/2
  const dy=from.y+from.height/2-to.y-to.height/2
  photo.animate([
    {transform:`translate(${dx}px,${dy}px) scale(${size})`,filter:'grayscale(1) invert(1)'},
    {transform:'translateY(-9vh)',filter:'none',offset:.48},
    {transform:'none'}
  ],timing)
  $('#film').animate([{opacity:0},{opacity:1}],{duration:380})
}
function close(){
  mode(false)
  origin?.focus({preventScroll:true,focusVisible:false})
}
mode(false)
$('#close').onclick = close
document.onkeydown = e => {
  if(reader.hidden) return
  if(e.key==='Escape') close()
  const direction = {ArrowUp:-1,ArrowLeft:-1,ArrowRight:1,ArrowDown:1}[e.key]
  if(direction){
    e.preventDefault()
    select(active+direction)
  }
}

function coast(vx,vy){
  if(reduced.matches) return
  // Freiner plus vite à la verticale, indépendamment du taux de rafraîchissement.
  vx=30*Math.tanh(vx/30)
  vy=18*Math.tanh(vy/18)
  let previous=performance.now()
  function tick(now){
    const dt=Math.max(0,Math.min(now-previous,32))
    previous=now
    const fx=Math.exp(-dt/120), fy=Math.exp(-dt/88)
    x+=vx*(1-fx)*120/16
    y+=vy*(1-fy)*88/16
    vx*=fx
    vy*=fy
    layout()
    if(Math.hypot(vx,vy)>.3) frame=requestAnimationFrame(tick)
  }
  frame=requestAnimationFrame(tick)
}
for(const area of [canvas,reader]){
  let start, last, dragged, vx, vy
  area.onpointerdown = e => {
    if(!e.isPrimary || e.button!==0 || e.target.closest('article')) return
    cancelAnimationFrame(frame)
    start = last = e
    dragged = false
    vx = vy = 0
    e.target.setPointerCapture(e.pointerId)
  }
  area.onpointermove = e => {
    if(pinch){start=null; dragged=true; return}
    if(start?.pointerId!==e.pointerId) return
    if(!dragged && Math.hypot(e.clientX-start.clientX,e.clientY-start.clientY)<6) return
    dragged = true
    if(area===reader) return
    canvas.classList.add('moving')
    const dx=e.clientX-last.clientX, dy=e.clientY-last.clientY
    const speed=16/Math.max(12,e.timeStamp-last.timeStamp)
    vx=dx*speed; vy=dy*speed
    x+=dx; y+=dy
    last=e
    layout()
  }
  area.onpointerup = e => {
    if(pinch){start=null; dragged=true; return}
    if(start?.pointerId!==e.pointerId) return
    if(dragged && area===reader){
      const dx=start.clientX-e.clientX, dy=start.clientY-e.clientY
      const delta=Math.abs(dx)>Math.abs(dy)?dx:dy
      if(Math.abs(delta)>32) select(active+Math.sign(delta))
    }else if(dragged && e.timeStamp-last.timeStamp<70) coast(vx,vy)
    start=null
    canvas.classList.remove('moving')
  }
  area.onpointercancel = () => {start=null; canvas.classList.remove('moving')}
  area.addEventListener('click',e=>{
    if(dragged && e.detail) e.stopPropagation()
  },true)
}
canvas.onwheel = e=>{
  if(e.ctrlKey) return
  cancelAnimationFrame(frame)
  const unit=e.deltaMode===1 ? 16 : e.deltaMode===2 ? innerHeight : 1
  x-=e.deltaX*unit
  if(reduced.matches) y-=e.deltaY*unit
  else advance(Math.max(-.16,Math.min(.16,e.deltaY*unit*.00069)))
  layout()
}
// Sur écran tactile, le pincement remplace la molette.
let pinch
function separation(touches){
  const [a,b]=touches
  return Math.hypot(a.clientX-b.clientX,a.clientY-b.clientY)
}
canvas.addEventListener('touchstart',e=>{
  if(e.touches.length!==2 || reduced.matches) return
  stopCamera()
  pinch=separation(e.touches)
  canvas.classList.remove('moving')
})
canvas.addEventListener('touchmove',e=>{
  if(!pinch || e.touches.length!==2) return
  const gap=separation(e.touches)
  advance((gap-pinch)*.0034)
  pinch=gap
})
for(const event of ['touchend','touchcancel']){
  canvas.addEventListener(event,e=>{if(!e.touches.length) pinch=null})
}
let lastWheel=0
reader.onwheel = e=>{
  const delta=Math.abs(e.deltaX)>Math.abs(e.deltaY)?e.deltaX:e.deltaY
  if(e.ctrlKey || e.target.closest('article') || Math.abs(delta)<3) return
  if(Date.now()-lastWheel>350){
    select(active+Math.sign(delta))
    lastWheel=Date.now()
  }
}
const audio=$('audio'), sound=$('#sound')
audio.volume=.5
function syncPlayback(){
  const playing=!audio.paused && !audio.error
  sound.classList.toggle('playing',playing)
  sound.setAttribute('aria-label',(playing?'Mettre en pause ':'Écouter ') + $('#track').textContent)
}
audio.onplaying=audio.onpause=syncPlayback
audio.ontimeupdate=()=>{
  const seconds=Math.floor(audio.currentTime)
  $('#elapsed').textContent=Math.floor(seconds/60)+':'+String(seconds%60).padStart(2,'0')
}
sound.onclick=async()=>{
  if(!audio.paused) return audio.pause()
  try{
    await audio.play()
  }catch{
    syncPlayback()
    $('#elapsed').textContent='Indisponible'
  }
}
