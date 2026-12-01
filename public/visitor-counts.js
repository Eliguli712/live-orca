(() => {
  if ((window.top !== window.self) || window.__liveOrcaCounts) return;
  window.__liveOrcaCounts = true;
  const endpoint = 'https://liveorca-visitor-activity.vercel.app/api/visitors';
  const scopes = {
    'live-orca.vercel.app': '/orca',
    'vrontiki-cynth.vercel.app': '/cynthiacetus',
    'moling-atlas-mobile.vercel.app': '/moling-atlas-mobile'
  };
  const raw = location.pathname.replace(/\.html?$/i,'').replace(/\/$/,'').replace(/\/index$/,'');
  const path = ((scopes[location.hostname] || '') + raw)
    .replace(/^\/Antiterrastrae(?=\/|$)/i,'')
    .replace(/^\/cv$/,'')
    .replace(/^\/orca$/,'/orca/gallery') || '/';
  if (!/^\/(?:[a-z0-9_-]+\/)*[a-z0-9_-]*$/i.test(path) || path.length > 170) return;
  const random = () => Array.from(crypto.getRandomValues(new Uint8Array(16)),
    byte => byte.toString(16).padStart(2,'0')).join('');
  const view = random();
  let session = random();
  try {
    session = sessionStorage.getItem('liveorca_tab') || session;
    sessionStorage.setItem('liveorca_tab',session);
  } catch { /* Browser storage is optional. */ }
  const translations = {
    zh: {title:'访问统计', labels:['全站在线','本页在线','全站累计','本页累计'],
      definition:'在线按最近两分半内发送信号的可见标签页估计。累计记录自功能上线开始。',
      stale:'暂时无法刷新', online:'在线', visits:'次访问'},
    en: {title:'Visitor activity', labels:['Site online','Page online','Site visits','Page visits'],
      definition:'Online estimates visible tabs active within 2½ minutes. Visits are counted from launch.',
      stale:'Update unavailable', online:'online', visits:'visits'}
  };
  const details = document.createElement('details');
  details.className = 'liveorca-counts';
  const style = document.createElement('style');
  style.textContent = `
  .liveorca-counts { position:relative; z-index:1; box-sizing:border-box; max-width:45rem; margin:1.25rem auto; padding:.75rem 1rem; border:1px solid #79a6a55c; border-radius:.7rem; font: .83rem/1.45 system-ui,sans-serif; color:inherit; }
  .liveorca-counts summary { cursor:pointer; font-weight:650; }
  .liveorca-counts summary::after { content:attr(data-live); margin-inline-start:.65rem; color:inherit; opacity:.87; font-variant-numeric:tabular-nums; }
  .liveorca-counts dl { display:grid; grid-template-columns:repeat(4,minmax(0,1fr)); gap:.65rem; margin:.8rem 0 .4rem; }
  .liveorca-counts dt { opacity:.8; }
  .liveorca-counts dd { margin:.17rem 0 0; font-size:1.25rem; font-weight:650; font-variant-numeric:tabular-nums; }
  .liveorca-counts p { margin:.5rem 0 0; opacity:.82; }
  @media(max-width:560px){ .liveorca-counts { margin-inline:.85rem; } .liveorca-counts dl { grid-template-columns:repeat(2,minmax(0,1fr)); } }`;
  document.head.append(style);
  const summary = document.createElement('summary');
  const list = document.createElement('dl');
  details.append(summary,list);
  const cells = translations.en.labels.map(() => {
    const card = document.createElement('div');
    const term = document.createElement('dt');
    const value = document.createElement('dd');
    value.textContent = '—';
    card.append(term,value);
    list.append(card);
    return {term,value};
  });
  const note = document.createElement('p');
  details.append(note);
  const anchor = document.querySelector('footer');
  if (anchor) anchor.before(details);
  else document.body.append(details);
  let counted = false, timer, busy = false, metrics, stale = false, missed = 0;
  function render() {
    const zh = document.documentElement.lang.startsWith('zh');
    const copy = translations[zh ? 'zh' : 'en'];
    const number = new Intl.NumberFormat(zh ? 'zh-CN' : 'en-US');
    summary.textContent = copy.title;
    note.textContent = stale ? `${copy.definition} ${copy.stale}` : copy.definition;
    cells.forEach(({term,value},index) => {
      term.textContent = copy.labels[index];
      value.textContent = metrics ? number.format(metrics[index]) : '—';
    });
    summary.dataset.live = metrics
      ? `${number.format(metrics[0])} ${copy.online} · ${number.format(metrics[2])} ${copy.visits}`
      : stale ? copy.stale : '…';
  }
  render();
  const language = new MutationObserver(render);
  language.observe(document.documentElement,{attributes:true,attributeFilter:['lang']});
  async function update() {
    clearTimeout(timer);
    if (document.hidden || busy) return;
    busy = true;
    try {
      const response = await fetch(endpoint,{
        method:'POST', headers:{'Content-Type':'application/json'},
        body:JSON.stringify({path,session,view,count:!counted}),
        signal:AbortSignal.timeout(8500), credentials:'omit'
      });
      if (!response.ok) throw new Error('Visitor activity unavailable');
      const {siteOnline,pageOnline,siteVisits,pageVisits,registered} = await response.json();
      const next = [siteOnline,pageOnline,siteVisits,pageVisits];
      if (!next.every(n => Number.isSafeInteger(n) && n >= 0)) throw new Error('Invalid visitor counts');
      metrics = next;
      stale = false;
      counted ||= registered !== false;
      missed = counted ? 0 : missed + 1;
    } catch {
      stale = true;
      missed++;
    } finally {
      busy = false;
      render();
      if (!document.hidden) {
        const interval = counted ? 55_000 : Math.min(55_000,6500*2**Math.min(4,Math.max(0,missed-1)));
        timer = setTimeout(update,interval + Math.random()*3500);
      }
    }
  }
  document.addEventListener('visibilitychange',update);
  window.addEventListener('pageshow',event => { if(event.persisted) update(); });
  update();
})();
