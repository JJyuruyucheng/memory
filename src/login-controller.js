// Official Turnstile integration: the widget supplies a token; only the server
// decides whether login is allowed. No credential or CAPTCHA answer lives here.
let scriptPromise;
const networkHint = '请换一个网络重试，并检查浏览器扩展是否拦截了验证。';
const browserHint = '请重新加载验证，或使用最新版 Chrome、Edge 重试。';
const slowVerificationMs = 20_000;

function verificationErrorMessage(value) {
  // Turnstile error codes are diagnostic identifiers, never HTML or token data.
  const candidate = typeof value === 'string' ? value : typeof value === 'number' && Number.isSafeInteger(value) ? String(value) : '';
  const code = /^[A-Za-z0-9]{1,16}$/.test(candidate) ? candidate : '';
  let message = '安全验证未通过，请重新加载后重试。';
  if (code === '200500') message = `安全验证连接失败。${networkHint}`;
  else if (code === '110600') message = '安全验证用时过长，请检查设备时间后重新加载。';
  else if (code === '110620') message = '验证操作已超时，请重新加载后完成验证。';
  else if (code === '200100') message = '设备时间或验证缓存异常，请校准时间并刷新页面。';
  else if (['110100', '110110', '110200', '400020', '400021', '400070'].includes(code)) message = '安全验证配置异常，请把错误码告诉管理员。';
  else if (/^(300|600)/.test(code)) message = `安全验证未通过。${browserHint}`;
  return code ? `${message}（错误码：${code}）` : message;
}

function loadTurnstile() {
  if (globalThis.turnstile) return Promise.resolve(globalThis.turnstile);
  if (!scriptPromise) scriptPromise = new Promise((resolve, reject) => {
    const script = document.createElement('script');
    script.src = 'https://challenges.cloudflare.com/turnstile/v0/api.js?render=explicit';
    script.async = true; script.defer = true;
    const timer = setTimeout(() => { script.remove(); scriptPromise = null; reject(new Error(`验证服务连接超时。${networkHint}`)); }, 15000);
    script.onload = () => {
      clearTimeout(timer);
      if (!globalThis.turnstile) { script.remove(); scriptPromise = null; reject(new Error('安全验证加载失败，请重试。')); }
      else resolve(globalThis.turnstile);
    };
    script.onerror = () => { clearTimeout(timer); script.remove(); scriptPromise = null; reject(new Error(`暂时无法连接安全验证服务。${networkHint}`)); };
    document.head.append(script);
  });
  return scriptPromise;
}

export function mountLoginVerification(root, {
  form = root.querySelector('#login-form'), isBusy = () => false, getConfig, busyMessage = '正在登录，请稍候…', size = 'flexible',
} = {}) {
  const submit = form.querySelector('[type="submit"]');
  const captcha = root.querySelector('#login-captcha');
  const status = root.querySelector('#verification-status');
  const retry = root.querySelector('#verification-retry');
  let token = '', widget, api, waitTimer, destroyed = false, loading = false, attempt = 0;
  const controller = new AbortController();
  submit.setAttribute('aria-describedby', status.id);
  status.tabIndex = -1;
  captcha.tabIndex = -1;
  const hasFocus = element => element.ownerDocument.activeElement === element;
  function message(text, allowRetry = false) {
    if (destroyed) return;
    clearTimeout(waitTimer);
    status.textContent = text;
    if (!allowRetry && hasFocus(retry)) status.focus({ preventScroll: true });
    retry.hidden = !allowRetry;
  }
  function invalidate(text, allowRetry = false) {
    token = ''; submit.disabled = true; message(text, allowRetry);
  }
  async function start() {
    if (loading || destroyed) return;
    const currentAttempt = ++attempt;
    const current = () => !destroyed && attempt === currentAttempt;
    const focusedRetry = hasFocus(retry);
    loading = true; invalidate('正在准备安全验证，通过后可提交。');
    try {
      if (widget !== undefined) { api.remove(widget); widget = undefined; }
      let config;
      if (getConfig) config = await getConfig();
      else {
        const response = await fetch('/auth/config', { cache: 'no-store', credentials: 'same-origin', signal: AbortSignal.any([controller.signal, AbortSignal.timeout(12000)]) });
        if (!response.ok || !response.headers.get('content-type')?.includes('application/json')) throw new Error('登录服务暂时不可用，请稍后重试。');
        config = await response.json();
      }
      if (!config.configured || typeof config.siteKey !== 'string' || !/^[A-Za-z0-9_-]{10,100}$/.test(config.siteKey) || config.action !== 'login') throw new Error('安全登录尚未配置完成，请联系管理员。');
      api = await loadTurnstile();
      if (destroyed) return;
      message('请完成上方安全验证，通过后可提交。');
      const retryAfter = text => { if (current()) invalidate(text, true); };
      waitTimer = setTimeout(() => {
        if (current()) message('安全验证还在进行。若组件没有响应，可以重新加载验证。', true);
      }, slowVerificationMs);
      widget = api.render(captcha, {
        sitekey: config.siteKey, action: 'login', theme: 'light', size, language: 'zh-cn',
        callback(value) {
          if (!current()) return;
          if (typeof value !== 'string' || !value) return retryAfter('安全验证未返回有效结果，请重新加载验证。');
          token = value;
          const busy = isBusy();
          submit.disabled = busy;
          message(busy ? busyMessage : '安全验证已完成，可以提交。');
        },
        'expired-callback'() { retryAfter('验证已过期，请重新完成验证。'); },
        'error-callback'(code) { retryAfter(verificationErrorMessage(code)); },
        'timeout-callback'() { retryAfter('验证操作已超时，请重新加载后完成验证。'); },
        'unsupported-callback'() { retryAfter('当前浏览器不支持安全验证，请使用最新版 Chrome、Edge。'); },
      });
      if (focusedRetry && hasFocus(status) && retry.hidden && submit.disabled) captcha.focus({ preventScroll: true });
    } catch (error) {
      if (!destroyed) invalidate(error.name === 'AbortError' || error.name === 'TimeoutError' ? '连接超时，请重新加载验证。' : error.message, true);
    } finally { loading = false; }
  }
  retry.addEventListener('click', start, { signal: controller.signal });
  start();
  return {
    getToken: () => destroyed ? '' : token,
    reset() {
      if (destroyed) return;
      invalidate('请重新完成安全验证，通过后可提交。', widget === undefined);
      if (api && widget !== undefined) api.reset(widget);
    },
    destroy() {
      destroyed = true; token = ''; controller.abort();
      clearTimeout(waitTimer);
      if (api && widget !== undefined) { api.remove(widget); widget = undefined; }
    },
  };
}
