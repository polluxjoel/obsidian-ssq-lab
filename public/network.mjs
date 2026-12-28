let state = null, switching = false;
export const onlineRevision = () => !switching && state?.online ? state.revision : null;

export function startNetwork() {
  const control = document.getElementById('networkMode');
  const line = document.getElementById('networkStatus');
  let sequence = 0, timer, channel;
  try { channel = new BroadcastChannel('obsidian-mode-4.3'); } catch {}

  function paint(next) {
    const changed = state?.revision !== next?.revision;
    state = next;
    control.disabled = !state || !!state.cloud;
    control.setAttribute('aria-checked', String(!!state?.online));
    control.setAttribute('aria-busy', 'false');
    control.title = !state ? '等待服务回应' : state.cloud ? '云端演示固定使用离线参数；本地版可切换' : state.online
      ? '切回本地，立即停用天气参考并取消在途核验'
      : '联网读取一次北京室外湿度与气压；核验公告仍需另点';
    const ref = state?.reference;
    let message;
    if (!state) message = '本机服务暂不可用，无法确认联网状态。';
    else if (state.cloud) message = '云端模拟 · 使用离线参数；联网及封存在本地版操作';
    else if (!state.online) message = '本地模拟 · 天气与核验离线';
    else if (state.weather === 'loading') message = '正在读取北京室外参考值，暂用本地参数';
    else if (ref) message = '北京 ' + ref.time.slice(11) + ' · 湿度 ' + ref.rh + '% · ' + ref.pressure + ' hPa';
    else message = '天气参考不可用 · 已回退本地参数';
    if (line.textContent !== message) line.textContent = message;
    line.dataset.state = state?.weather || 'unknown';
    const credit = document.getElementById('weatherCredit');
    credit.hidden = !ref;
    if (ref && !credit.querySelector('a')) {
      const link = document.createElement('a');
      link.href = 'https://open-meteo.com/';
      link.rel = 'noopener noreferrer';
      link.target = '_blank';
      link.textContent = 'Open-Meteo · CC BY 4.0';
      credit.replaceChildren(' 天气参考：', link);
    } else if (!ref) credit.replaceChildren();
    if (changed) window.dispatchEvent(new Event('obsidian:mode'));
    clearTimeout(timer);
    const delay = !state ? 4000 : state.weather === 'loading' ? 400 : 15000;
    timer = setTimeout(refresh, delay);
  }

  async function request(headers) {
    const res = await fetch('/api/network', {
      method:headers ? 'POST' : 'GET', headers, cache:'no-store', signal:AbortSignal.timeout(4500)
    });
    if (!res.ok) throw Error('Mode changed');
    const next = await res.json();
    if (typeof next.online !== 'boolean' || typeof next.revision !== 'string') throw Error('Invalid status');
    return next;
  }
  async function refresh() {
    if (switching) return;
    const id = ++sequence;
    let next;
    try { next = await request(); } catch { next = null; }
    if (id === sequence) paint(next);
  }

  control.addEventListener('click', async () => {
    if (!state || state.cloud || switching) return;
    switching = true;
    ++sequence;
    clearTimeout(timer);
    control.setAttribute('aria-busy','true');
    const mode = state.online ? 'local' : 'online';
    line.textContent = state.online ? '正在切回本地…' : '正在启用联网参考…';
    try {
      const next = await request({'X-Obsidian-Mode':mode, 'X-Obsidian-Revision':state.revision});
      switching = false;
      paint(next);
      channel?.postMessage('sync');
    } catch {
      // Never retry an opt-in on a new server or silently reverse another tab.
      switching = false;
      await refresh();
    }
  });
  channel?.addEventListener('message', refresh);
  window.addEventListener('focus', refresh);
  window.addEventListener('pageshow', refresh);
  document.addEventListener('visibilitychange', () => { if (!document.hidden) void refresh(); });
  void refresh();
}
