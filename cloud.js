/* AQGym: đăng nhập email, quên mật khẩu, lưu dữ liệu theo tài khoản (Supabase)
   Việc cần làm: thay https://qygqkjmbznvzcgcjksse.supabase.co và sb_publishable_J3XRc2fPUBeORsAH29kK8w_4jIQ3WZC bằng 2 giá trị
   lấy ở Supabase > Project Settings > API. Giữ nguyên dấu nháy.
   Anon key (hoặc Publishable key) dùng được trên web. Tuyệt đối không dán service_role key. */
(() => {
  const SUPABASE_URL = 'https://qygqkjmbznvzcgcjksse.supabase.co';
  const SUPABASE_ANON_KEY = 'sb_publishable_J3XRc2fPUBeORsAH29kK8w_4jIQ3WZC';

  const READY = !SUPABASE_URL.includes('PASTE') && !SUPABASE_ANON_KEY.includes('PASTE') && !!window.supabase;
  const sb = READY ? window.supabase.createClient(SUPABASE_URL, SUPABASE_ANON_KEY) : null;

  let cloudUid = null;   // id tài khoản đang đăng nhập trên mạng
  let loaded = false;    // đã tải được dữ liệu từ mạng; chưa thì không ghi lên mạng để tránh đè dữ liệu
  let lastPushed = '';
  let lastErr = '';

  const appUrl = () => location.origin + location.pathname;
  const emailOk = s => /^\S+@\S+\.\S+$/.test(s);
  const needCloud = () => say('Chưa điền SUPABASE_URL và SUPABASE_ANON_KEY trong cloud.js', '#amsg');
  const VI = {
    'Invalid login credentials': 'Sai email hoặc mật khẩu.',
    'User already registered': 'Email này đã có tài khoản. Hãy đăng nhập.',
    'Email not confirmed': 'Email chưa xác nhận. Hãy mở thư và bấm link xác nhận.',
    'Password should be at least 6 characters.': 'Mật khẩu cần ít nhất 6 ký tự.'
  };
  const viMsg = e => VI[e.message] || e.message;

  /* ---------- Lưu dữ liệu lên mạng ---------- */
  const snapshot = () => ({ user_id: cloudUid, data: JSON.parse(JSON.stringify(D)) });

  async function pushBody(body) {
    if (!sb || !body || !body.user_id) return;
    const s = JSON.stringify(body.data);
    if (s === lastPushed) return;
    const { error } = await sb.from('user_data').upsert(body);
    if (error) {
      if (error.message !== lastErr) { lastErr = error.message; say('Chưa lưu được lên mạng: ' + error.message); }
    } else {
      lastPushed = s;
      lastErr = '';
    }
  }
  const pushData = () => { if (cloudUid && loaded) pushBody({ user_id: cloudUid, data: D }); };
  setInterval(pushData, 4000);
  document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'hidden') pushData(); });

  /* ---------- Vào app sau khi đăng nhập ---------- */
  async function startSession(session) {
    const u = session.user;
    if (cloudUid === u.id) return;
    cloudUid = u.id;
    const name = (u.user_metadata && (u.user_metadata.full_name || u.user_metadata.name)) || (u.email || '').split('@')[0];
    U[u.id] = { n: name, e: u.email || '' };
    W('aq_users', U);
    const { data, error } = await sb.from('user_data').select('data').eq('user_id', u.id).maybeSingle();
    loaded = !error;
    if (error) say('Không tải được dữ liệu từ mạng. Hãy mở lại app khi có mạng để tránh mất dữ liệu.');
    else if (data) localStorage.setItem('aq_d_' + u.id, JSON.stringify(data.data));
    enter(u.id);
    lastPushed = (loaded && data) ? JSON.stringify(D) : '';
  }

  if (sb) {
    sb.auth.onAuthStateChange((event, session) => {
      if (event === 'PASSWORD_RECOVERY') return showReset();
      if (session && (event === 'INITIAL_SESSION' || event === 'SIGNED_IN')) return startSession(session);
      if (!session && (me || cloudUid)) {
        cloudUid = null; loaded = false; me = null; D = {};
        W('aq_me', null);
        go('auth');
      }
    });
  } else {
    say('Chưa cấu hình Supabase trong cloud.js', '#amsg');
  }

  /* ---------- Đăng ký, đăng nhập ---------- */
  window.login = async () => {
    if (!sb) return needCloud();
    const { error } = await sb.auth.signInWithPassword({
      email: document.getElementById('l-id').value.trim().toLowerCase(),
      password: document.getElementById('l-pw').value
    });
    if (error) say(viMsg(error), '#amsg');
  };

  window.reg = async () => {
    if (!sb) return needCloud();
    const name = document.getElementById('r-nm').value.trim();
    const em = document.getElementById('r-em').value.trim().toLowerCase();
    const pw = document.getElementById('r-pw').value;
    if (!name) return say('Nhập họ và tên.', '#amsg');
    if (!emailOk(em)) return say('Email chưa đúng định dạng.', '#amsg');
    if (pw.length < 6) return say('Mật khẩu cần ít nhất 6 ký tự.', '#amsg');
    const { data, error } = await sb.auth.signUp({
      email: em, password: pw,
      options: { data: { full_name: name }, emailRedirectTo: appUrl() }
    });
    if (error) return say(viMsg(error), '#amsg');
    if (!data.session) { tab('login'); say('Đã gửi email xác nhận. Bấm link trong thư rồi đăng nhập.', '#amsg'); }
  };

  const phoneBtn = document.querySelector('[data-a="rm"][data-m="ph"]');
  if (phoneBtn) phoneBtn.hidden = true;
  rmode = 'em';
  // Chỉ còn nút đăng ký bằng email: cho nút chiếm cả hàng và nằm giữa
  const regStyle = document.createElement('style');
  regStyle.textContent = '#f-reg > .g2 { grid-template-columns: 1fr; } #f-reg > .g2 > [data-a="rm"][data-m="em"] { display: block; width: 100%; text-align: center; }';
  document.head.appendChild(regStyle);
  document.getElementById('l-id').placeholder = 'Email';

  /* ---------- Quên mật khẩu ---------- */
  const forgot = document.createElement('a');
  forgot.href = '#';
  forgot.textContent = 'Quên mật khẩu?';
  forgot.style.cssText = 'display:block;text-align:center;margin-top:10px;color:var(--red)';
  forgot.onclick = async e => {
    e.preventDefault();
    if (!sb) return needCloud();
    const em = document.getElementById('l-id').value.trim().toLowerCase();
    if (!emailOk(em)) return say('Nhập email vào ô trên rồi bấm Quên mật khẩu.', '#amsg');
    const { error } = await sb.auth.resetPasswordForEmail(em, { redirectTo: appUrl() });
    say(error ? viMsg(error) : 'Đã gửi email đặt lại mật khẩu. Kiểm tra cả thư rác.', '#amsg');
  };
  document.getElementById('f-login').appendChild(forgot);

  function showReset() {
    let v = document.getElementById('v-reset');
    if (!v) {
      v = document.createElement('section');
      v.id = 'v-reset';
      v.className = 'v';
      v.innerHTML = '<div class="sec"><h2>Đặt mật khẩu mới</h2><div class="col" style="margin-top:10px"><input id="np1" type="password" placeholder="Mật khẩu mới (ít nhất 6 ký tự)" autocomplete="new-password"><button class="btn w" id="np-go">Lưu mật khẩu</button></div></div>';
      document.querySelector('main').appendChild(v);
      document.getElementById('np-go').onclick = async () => {
        const pw = document.getElementById('np1').value;
        if (pw.length < 6) return say('Mật khẩu cần ít nhất 6 ký tự.');
        const { error } = await sb.auth.updateUser({ password: pw });
        if (error) return say(viMsg(error));
        await sb.auth.signOut();
        go('auth');
        say('Đã đổi mật khẩu. Hãy đăng nhập bằng mật khẩu mới.', '#amsg');
      };
    }
    document.querySelectorAll('.v').forEach(x => x.classList.toggle('on', x === v));
    scrollTo(0, 0);
  }

  /* ---------- Google, Facebook ---------- */
  document.addEventListener('click', e => {
    const b = e.target.closest('[data-a="social"]');
    if (!b) return;
    e.preventDefault();
    e.stopImmediatePropagation();
    if (!sb) return needCloud();
    sb.auth.signInWithOAuth({ provider: b.dataset.p.toLowerCase(), options: { redirectTo: appUrl() } })
      .then(({ error }) => { if (error) say(viMsg(error), '#amsg'); });
  }, true);

  /* ---------- Đăng xuất: lưu dữ liệu lần cuối rồi mới thoát ---------- */
  document.addEventListener('click', async e => {
    if (!sb || !cloudUid || !e.target.closest('[data-a="logout"]')) return;
    const body = loaded ? snapshot() : null;
    cloudUid = null;
    loaded = false;
    await pushBody(body);
    await sb.auth.signOut();
  }, true);
})();
