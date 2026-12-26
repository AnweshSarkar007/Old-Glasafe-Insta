// Visual reference only. Adapt this to the scoped component lifecycle. The demo uses its own modal and DOM selectors.
// Keep the press feedback visible when a filter or navigation action redraws its button.
const pulses = new WeakMap()
function pulseButton(button, x, y) {
  const rect = button.getBoundingClientRect()
  if(!rect.width || !rect.height) return
  const px = x*rect.width, py = y*rect.height
  const radius = Math.ceil(Math.hypot(Math.max(px,rect.width-px),Math.max(py,rect.height-py)))
  const values = {'tap-x':px,'tap-y':py,'radius':radius,'diameter':radius*2,'pulse-x':px-radius,'pulse-y':py-radius}
  for(const [key,value] of Object.entries(values)) button.style.setProperty('--'+key,value+'px')
  clearTimeout(pulses.get(button))
  button.classList.remove('pulse')
  void button.offsetWidth
  button.classList.add('pulse')
  pulses.set(button,setTimeout(()=>button.classList.remove('pulse'),390))
}
document.addEventListener('click',event=>{
  const b = event.target.closest('button:enabled:not(.scrim)')
  if(!b) return
  const r = b.getBoundingClientRect()
  const relative = (p,size)=>Math.min(1,Math.max(0,p/size))
  const x = event.detail ? relative(event.clientX-r.left,r.width) : .5
  const y = event.detail ? relative(event.clientY-r.top,r.height) : .5
  const group=b.closest('.tabs,.metrics,.switch,.toolbar,.queue,aside,.foot,.filters,.head')
  const host=group?.tagName==='ASIDE'?'aside':group?'.'+group.classList[0]:''
  const wasKeyboard = event.detail===0
  requestAnimationFrame(()=>{
    let target=b
    if(!b.isConnected){
      if(!host) return
      const parent=document.querySelector(host)
      if(!parent) return
      target=b.dataset.act ? parent.querySelector('[data-act="'+CSS.escape(b.dataset.act)+'"]') : parent.querySelector('button:not([type="button"])')
    }
    if(!target || target.disabled) return
    if(wasKeyboard && !modal.open && !b.isConnected) target.focus({preventScroll:true})
    pulseButton(target,x,y)
  })
},true)
document.addEventListener('keydown',e=>{
  if(e.key===' '||e.key==='Enter') e.target.closest('button:enabled')?.classList.add('keypress')
})
function releaseKeys(){document.querySelectorAll('button.keypress').forEach(b=>b.classList.remove('keypress'))}
document.addEventListener('keyup',releaseKeys)
document.addEventListener('focusout',releaseKeys)
window.addEventListener('blur',releaseKeys)

