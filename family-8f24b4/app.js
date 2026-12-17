(() => {
  const C = window.CONFIG
  const $ = (s) => document.querySelector(s)
  const params = new URLSearchParams(location.search)
  const TEST = !C.endpoint
  const MOCKCAM = params.has('mockcam') // canvas stand-in for a camera, for testing on a computer

  const state = { side: null, name: '', relation: '', prompt: null, blob: null, mime: '', duration: 0, stats: null, skipped: [] }

  if (TEST) $('#testbar').hidden = false

  // ---------- petals ----------
  const petals = document.querySelector('.petals')
  for (let i = 0; i < 14; i++) {
    const p = document.createElement('i')
    p.style.left = Math.random() * 100 + '%'
    p.style.animationDuration = 9 + Math.random() * 10 + 's'
    p.style.animationDelay = -Math.random() * 18 + 's'
    p.style.transform = `scale(${0.6 + Math.random() * 0.8})`
    petals.appendChild(p)
  }

  // ---------- navigation ----------
  function go(id) {
    document.querySelectorAll('.screen').forEach((s) => s.classList.toggle('on', s.id === id))
    window.scrollTo(0, 0)
    if (id !== 's-record') stopCamera()
    if (id === 's-record' && !state.blob) startCamera()
  }
  document.querySelectorAll('[data-go]').forEach((b) => b.addEventListener('click', () => go(b.dataset.go)))

  // ---------- stats (for "N people have recorded" and fair question rotation) ----------
  async function loadStats() {
    if (TEST) return
    try {
      const r = await fetch(C.endpoint + '?action=stats')
      state.stats = await r.json()
      const n = state.stats.total || 0
      if (n > 0) {
        $('#count').textContent = n === 1 ? '1 family member has recorded so far' : `${n} family members have recorded so far`
        $('#count').hidden = false
      }
    } catch (e) { /* not important */ }
  }
  loadStats()

  // ---------- side ----------
  document.querySelectorAll('[data-side]').forEach((b) => b.addEventListener('click', () => {
    state.side = b.dataset.side
    document.body.classList.toggle('side-his', state.side === 'his')
    $('.rel-to').textContent = state.side === 'her' ? C.her : C.him
    buildChips()
    go('s-who')
  }))

  // ---------- who ----------
  function buildChips() {
    const box = $('#chips')
    box.innerHTML = ''
    state.relation = ''
    $('#relOther').hidden = true
    ;[...C.relations[state.side], 'Other'].forEach((r) => {
      const c = document.createElement('button')
      c.type = 'button'; c.className = 'chip'; c.textContent = r
      c.addEventListener('click', () => {
        box.querySelectorAll('.chip').forEach((x) => x.classList.toggle('on', x === c))
        const other = r === 'Other'
        $('#relOther').hidden = !other
        state.relation = other ? $('#relOther').value.trim() : r
        if (other) $('#relOther').focus()
        checkWho()
      })
      box.appendChild(c)
    })
    checkWho()
  }
  $('#relOther').addEventListener('input', () => { state.relation = $('#relOther').value.trim(); checkWho() })
  $('#name').addEventListener('input', checkWho)
  function checkWho() {
    state.name = $('#name').value.trim()
    $('#whoNext').disabled = !(state.name && state.relation)
  }
  $('#whoNext').addEventListener('click', () => { state.clips = []; setPrompt(0); go('s-prompt') })

  // ---------- prompts (two per person) ----------
  function setPrompt(i) {
    state.q = i
    state.prompt = C.prompts[state.side][i]
    state.blob = null
    $('#qStep').textContent = `Question ${i + 1} of 2`
    $('#qTitle').textContent = i === 0 ? 'Your first question' : 'And one more'
    $('#promptText').textContent = state.prompt.text
    $('#frameQ').textContent = state.prompt.text
    $('#useIt').textContent = i === 0 ? 'Next question' : 'Submit'
  }
  $('#promptBack').addEventListener('click', () => {
    if (state.q === 1) { setPrompt(0); go('s-prompt') } else go('s-who')
  })
  $('#openCam').addEventListener('click', () => { state.blob = null; go('s-record') })

  // ---------- camera ----------
  let stream = null, rec = null, chunks = [], t0 = 0, raf = 0, stopTimer = 0
  const live = $('#live'), review = $('#review')

  function pickMime() {
    const opts = ['video/mp4;codecs=avc1,mp4a', 'video/mp4', 'video/webm;codecs=vp9,opus', 'video/webm;codecs=vp8,opus', 'video/webm']
    return opts.find((m) => window.MediaRecorder && MediaRecorder.isTypeSupported(m)) || ''
  }

  function mockStream() {
    const cv = document.createElement('canvas'); cv.width = 720; cv.height = 1280
    const x = cv.getContext('2d')
    let f = 0
    const draw = () => {
      f++
      const g = x.createLinearGradient(0, 0, 0, 1280)
      g.addColorStop(0, '#5A3A44'); g.addColorStop(1, '#C98A7E')
      x.fillStyle = g; x.fillRect(0, 0, 720, 1280)
      x.fillStyle = 'rgba(255,240,230,.85)'
      x.beginPath(); x.arc(360, 600 + Math.sin(f / 20) * 6, 150, 0, Math.PI * 2); x.fill()
      x.beginPath(); x.ellipse(360, 1080, 300, 240, 0, Math.PI, 0); x.fill()
      x.fillStyle = 'rgba(255,255,255,.7)'; x.font = '600 34px Manrope'; x.textAlign = 'center'
      x.fillText('test camera', 360, 1240)
      requestAnimationFrame(draw)
    }
    draw()
    return cv.captureStream(30)
  }

  async function startCamera() {
    $('#camError').hidden = true
    live.hidden = false; review.hidden = true
    $('#ctlRecord').hidden = false; $('#ctlReview').hidden = true
    $('#frameQ').hidden = false
    resetRing()
    try {
      if (MOCKCAM) stream = mockStream()
      else stream = await navigator.mediaDevices.getUserMedia({
        video: { facingMode: 'user', width: { ideal: 720 }, height: { ideal: 1280 }, frameRate: { ideal: 30 } },
        audio: { echoCancellation: true, noiseSuppression: true },
      })
      live.srcObject = stream
      live.play().catch(() => {})
      if (!window.MediaRecorder) throw new Error('no recorder')
    } catch (e) {
      $('#camError').hidden = false
      $('#ctlRecord').hidden = true
    }
  }
  function stopCamera() {
    cancelAnimationFrame(raf); clearTimeout(stopTimer)
    if (rec && rec.state !== 'inactive') { rec.onstop = null; rec.stop() }
    if (stream) stream.getTracks().forEach((t) => t.stop())
    stream = null
  }

  const ring = $('#ring'), RING = 289
  function resetRing() { ring.style.strokeDashoffset = RING; $('#shutter').classList.remove('rec'); $('#recTime').hidden = true }

  $('#shutter').addEventListener('click', () => {
    if (rec && rec.state === 'recording') { if (performance.now() - t0 > 2000) rec.stop(); return }
    if (!stream) return
    countdown(3, startRecording)
  })
  function countdown(n, done) {
    const el = $('#countdown')
    el.hidden = false; el.textContent = n
    $('#shutter').disabled = true
    const tick = () => {
      n--
      if (n === 0) { el.hidden = true; $('#shutter').disabled = false; done(); return }
      el.textContent = n; setTimeout(tick, 800)
    }
    setTimeout(tick, 800)
  }
  function startRecording() {
    chunks = []
    state.mime = pickMime()
    try {
      rec = new MediaRecorder(stream, { ...(state.mime && { mimeType: state.mime }), videoBitsPerSecond: 2000000, audioBitsPerSecond: 96000 })
    } catch (e) { rec = new MediaRecorder(stream); state.mime = '' }
    rec.ondataavailable = (e) => e.data.size && chunks.push(e.data)
    rec.onstop = finishRecording
    rec.start(250)
    t0 = performance.now()
    $('#shutter').classList.add('rec'); $('#shutter').setAttribute('aria-label', 'Stop recording')
    $('#recTime').hidden = false
    const loop = () => {
      const s = (performance.now() - t0) / 1000
      ring.style.strokeDashoffset = RING * (1 - Math.min(s / C.maxSeconds, 1))
      $('#recTime span').textContent = '0:' + String(Math.floor(s)).padStart(2, '0')
      raf = requestAnimationFrame(loop)
    }
    loop()
    stopTimer = setTimeout(() => rec.state === 'recording' && rec.stop(), C.maxSeconds * 1000)
  }
  function finishRecording() {
    cancelAnimationFrame(raf); clearTimeout(stopTimer)
    state.duration = Math.round((performance.now() - t0) / 100) / 10
    const type = (state.mime || (chunks[0] && chunks[0].type) || 'video/webm').split(';')[0]
    state.mime = type
    state.blob = new Blob(chunks, { type })
    showReview()
  }
  function showReview() {
    stopCamera()
    resetRing()
    live.hidden = true; $('#camError').hidden = true; $('#frameQ').hidden = true
    review.hidden = false
    review.src = URL.createObjectURL(state.blob)
    $('#ctlRecord').hidden = true; $('#ctlReview').hidden = false
    $('#shutter').setAttribute('aria-label', 'Start recording')
  }
  $('#redo').addEventListener('click', () => { state.blob = null; startCamera() })
  $('#useIt').addEventListener('click', () => {
    state.clips[state.q] = { promptId: state.prompt.id, prompt: state.prompt.text, blob: state.blob, mime: state.mime, duration: state.duration }
    if (state.q === 0) { setPrompt(1); go('s-prompt') } else send()
  })
  $('#camBack').addEventListener('click', () => go('s-prompt'))

  // ---------- upload instead ----------
  const MAX_UPLOAD = 30 * 1024 * 1024
  function onFile(e) {
    const f = e.target.files[0]
    e.target.value = ''
    if (!f) return
    if (f.size > MAX_UPLOAD) { alert('That video is too large. Please record a short one (about 10 seconds) here instead.'); return }
    const v = document.createElement('video')
    v.preload = 'metadata'
    v.onloadedmetadata = () => {
      if (v.duration && v.duration > 25) { alert('Please keep it under 15 seconds.'); return }
      state.blob = f; state.mime = f.type || 'video/mp4'; state.duration = Math.round((v.duration || 0) * 10) / 10
      go('s-record'); showReview()
    }
    v.onerror = () => { state.blob = f; state.mime = f.type || 'video/mp4'; state.duration = 0; go('s-record'); showReview() }
    v.src = URL.createObjectURL(f)
  }
  $('#file').addEventListener('change', onFile)
  $('#file2').addEventListener('change', onFile)

  // ---------- send ----------
  $('#retry').addEventListener('click', send)

  function toBase64(blob) {
    return new Promise((res, rej) => {
      const r = new FileReader()
      r.onload = () => res(String(r.result).split(',')[1])
      r.onerror = rej
      r.readAsDataURL(blob)
    })
  }
  function setBar(p) { $('#bar').style.width = Math.round(p * 100) + '%' }

  async function send() {
    go('s-send')
    $('#retry').hidden = true
    $('#sendMsg').textContent = 'Please keep this page open.'
    setBar(0.03)
    const extOf = (m) => (m.includes('quicktime') ? 'mov' : m.includes('mp4') ? 'mp4' : 'webm')
    const payload = {
      key: C.key, side: state.side, name: state.name, relation: state.relation,
      videos: state.clips.map((c) => ({ promptId: c.promptId, prompt: c.prompt, mime: c.mime, ext: extOf(c.mime), duration: c.duration })),
    }
    if (TEST) { // pretend
      let p = 0
      const t = setInterval(() => { p += 0.08; setBar(Math.min(p, 1)); if (p >= 1) { clearInterval(t); done() } }, 120)
      return
    }
    try {
      for (let i = 0; i < state.clips.length; i++) payload.videos[i].video = await toBase64(state.clips[i].blob)
      await new Promise((res, rej) => {
        const x = new XMLHttpRequest()
        x.open('POST', C.endpoint)
        x.setRequestHeader('Content-Type', 'text/plain;charset=utf-8')
        x.upload.onprogress = (e) => e.lengthComputable && setBar(0.05 + 0.9 * (e.loaded / e.total))
        x.onload = () => {
          try { const r = JSON.parse(x.responseText); r.ok ? res(r) : rej(new Error(r.error || 'failed')) }
          catch (e) { rej(e) }
        }
        x.onerror = () => rej(new Error('network'))
        x.send(JSON.stringify(payload))
      })
      setBar(1)
      done()
    } catch (e) {
      $('#sendMsg').textContent = 'It didn’t go through. Check your internet and try again. Your video is still here.'
      $('#retry').hidden = false
    }
  }
  function done() {
    $('#doneName').textContent = state.name.split(' ')[0]
    go('s-done')
    loadStats()
  }

  $('#another').addEventListener('click', () => {
    state.blob = null; state.clips = []
    $('#name').value = ''
    buildChips()
    go('s-who')
  })
  $('#share').addEventListener('click', async () => {
    const url = location.origin + location.pathname
    const text = `We’re making a surprise for ${C.her}. Record a 10-second video for her (please keep it secret!)`
    if (navigator.share) { try { await navigator.share({ title: 'A surprise for ' + C.her, text, url }) } catch (e) {} }
    else { window.open('https://wa.me/?text=' + encodeURIComponent(text + ' ' + url)) }
  })

  // ---------- start ----------
  // ?screen=<id> jumps to a screen (for design previews), e.g. ?screen=s-prompt&side=her
  const jump = params.get('screen')
  if (jump) {
    if (params.get('side')) document.querySelector(`[data-side="${params.get('side')}"]`).click()
    if (params.get('name')) { $('#name').value = params.get('name'); checkWho() }
    if (jump !== 's-who' && jump !== 's-side' && jump !== 's-welcome') { state.clips = []; setPrompt(+params.get('q') || 0) }
    go(jump)
  } else go('s-welcome')
})()
