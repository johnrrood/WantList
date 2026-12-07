require('dotenv').config();
const express = require('express');
const path = require('path');
const fs = require('fs');
const sgMail = require('@sendgrid/mail');

const app = express();
const PORT = process.env.PORT || 3000;
const DATA_FILE = path.join(__dirname, 'requests.json');

if (process.env.SENDGRID_API_KEY) sgMail.setApiKey(process.env.SENDGRID_API_KEY);

const SEED = [
  { id: 'seed1', customer_number: 'SEED', message: 'Looking for an 810 Shotgun with wooden stock', status: 'open', notes: '', created_at: new Date(Date.now() - 86400000 * 2).toISOString() },
  { id: 'seed2', customer_number: 'SEED', message: '10/22 Butler Creek stock', status: 'open', notes: '', created_at: new Date(Date.now() - 86400000).toISOString() },
  { id: 'seed3', customer_number: 'SEED', message: 'Barrel threading / gunsmith work', status: 'open', notes: '', created_at: new Date(Date.now() - 3600000 * 8).toISOString() },
  { id: 'seed4', customer_number: 'SEED', message: 'Marlin 1894 .357 / .44 Mag', status: 'open', notes: '', created_at: new Date(Date.now() - 3600000 * 4).toISOString() },
  { id: 'seed5', customer_number: 'SEED', message: 'Holsters – various', status: 'open', notes: '', created_at: new Date(Date.now() - 3600000 * 2).toISOString() }
];

function loadRequests() {
  try {
    if (fs.existsSync(DATA_FILE)) return JSON.parse(fs.readFileSync(DATA_FILE, 'utf8'));
  } catch (e) {}
  saveRequests(SEED);
  return [...SEED];
}
function saveRequests(data) {
  fs.writeFileSync(DATA_FILE, JSON.stringify(data, null, 2));
}

app.use(express.urlencoded({ extended: true }));
app.use(express.json());

app.get('/api/open', (req, res) => {
  const open = loadRequests().filter(r => r.status === 'open');
  res.json(open.map(r => ({ message: r.message, created_at: r.created_at })));
});

app.get('/', (req, res) => {
  const open = loadRequests().filter(r => r.status === 'open');
  res.send(renderBoard(open));
});

app.get('/post', (req, res) => {
  res.sendFile(path.join(__dirname, 'public', 'post.html'));
});

app.post('/submit', async (req, res) => {
  const message = (req.body.message || '').trim();
  const customer_number = (req.body.customer_number || 'Guest').trim() || 'Guest';

  if (message.length < 3) {
    return res.status(400).send('Please enter a longer request.');
  }

  const requests = loadRequests();
  requests.unshift({
    id: Date.now().toString(),
    customer_number,
    message,
    status: 'open',
    notes: '',
    created_at: new Date().toISOString()
  });
  saveRequests(requests);

  if (process.env.SENDGRID_API_KEY) {
    try {
      await sgMail.send({
        to: process.env.EMAIL_TO || 'john@madisonvillegunco.com',
        from: { email: process.env.EMAIL_FROM || 'john@madisonvillegunco.com', name: process.env.EMAIL_FROM_NAME || 'Madisonville Gun Company & Rood Range' },
        replyTo: process.env.EMAIL_FROM || 'john@madisonvillegunco.com',
        subject: `New Wanted Request – ${customer_number}`,
        text: `Customer: ${customer_number}\n\n${message}`,
        html: `<h2>New Wanted Request</h2><p><b>Customer:</b> ${customer_number}</p><blockquote>${message.replace(/\n/g,'<br>')}</blockquote>`
      });
    } catch (e) { console.error(e); }
  }

  res.redirect('/');
});

function checkAuth(req, res, next) {
  const pw = req.query.password || req.body.password;
  if (pw === process.env.ADMIN_PASSWORD) return next();
  res.status(401).send(`<form method="GET" action="/admin" style="font-family:sans-serif;max-width:280px;margin:100px auto;text-align:center"><h2>Admin</h2><input type="password" name="password" style="padding:8px;width:100%"><br><br><button>Login</button></form>`);
}

app.get('/admin', checkAuth, (req, res) => {
  res.send(renderAdmin(loadRequests(), req.query.password));
});

app.post('/admin/update', checkAuth, (req, res) => {
  const requests = loadRequests();
  const item = requests.find(r => r.id === req.body.id);
  if (item) {
    if (req.body.status) item.status = req.body.status;
    if (req.body.notes !== undefined) item.notes = req.body.notes;
    saveRequests(requests);
  }
  res.redirect('/admin?password=' + encodeURIComponent(req.body.password));
});

app.use(express.static(path.join(__dirname, 'public')));

function renderBoard(requests) {
  const items = requests.map(r => {
    const d = new Date(r.created_at);
    const stamp = d.toLocaleDateString() + ' · ' + d.toLocaleTimeString([], {hour: 'numeric', minute:'2-digit'});
    return `
      <div class="item">
        <div class="stamp">${stamp}</div>
        <div class="msg">${r.message.replace(/</g,'<').replace(/\n/g,'<br>')}</div>
      </div>`;
  }).join('') || '<p class="empty">No open requests right now.</p>';

  return `<!DOCTYPE html><html><head>
<title>Wanted Board</title>
<meta name="viewport" content="width=device-width,initial-scale=1">
<style>
body{font-family:-apple-system,BlinkMacSystemFont,sans-serif;background:#111;color:#eee;margin:0;padding:24px}
.wrap{max-width:680px;margin:0 auto}
h1{color:#f2d184;text-align:center;font-size:28px;margin-bottom:4px}
.sub{text-align:center;color:#aaa;margin-bottom:28px;font-size:15px}
.item{background:#1a1a1a;border:1px solid #333;border-left:4px solid #d7b15b;border-radius:6px;padding:14px 16px;margin-bottom:10px}
.stamp{color:#888;font-size:12px;margin-bottom:6px}
.msg{font-size:16px;line-height:1.45}
.empty{text-align:center;color:#666;padding:20px}
.post{display:block;width:fit-content;margin:32px auto 0;background:#d7b15b;color:#111;font-weight:bold;padding:12px 24px;border-radius:6px;text-decoration:none}
.post:hover{background:#e0c070}
</style></head><body>
<div class="wrap">
  <h1>WANTED</h1>
  <p class="sub">Open requests from customers</p>
  ${items}
  <a class="post" href="/post">Post a Request</a>
</div></body></html>`;
}

function renderAdmin(requests, password) {
  const rows = requests.map(r => `
    <tr>
      <td>${new Date(r.created_at).toLocaleString()}</td>
      <td>${r.customer_number}</td>
      <td>${r.message.replace(/</g,'<')}</td>
      <td>
        <form method="POST" action="/admin/update" style="margin:0">
          <input type="hidden" name="password" value="${password}">
          <input type="hidden" name="id" value="${r.id}">
          <select name="status" onchange="this.form.submit()">
            <option ${r.status==='open'?'selected':''}>open</option>
            <option ${r.status==='matched'?'selected':''}>matched</option>
            <option ${r.status==='closed'?'selected':''}>closed</option>
          </select>
        </form>
      </td>
      <td>
        <form method="POST" action="/admin/update">
          <input type="hidden" name="password" value="${password}">
          <input type="hidden" name="id" value="${r.id}">
          <input type="hidden" name="status" value="${r.status}">
          <input name="notes" value="${(r.notes||'').replace(/"/g,'"')}" style="width:130px">
          <button>Save</button>
        </form>
      </td>
    </tr>`).join('');
  return `<!DOCTYPE html><html><head><title>Admin</title>
<style>body{font-family:sans-serif;margin:20px;background:#f5f5f5}table{width:100%;border-collapse:collapse;background:#fff}th,td{border:1px solid #ddd;padding:8px}th{background:#222;color:#fff}</style>
</head><body><h1>Requests</h1><p><a href="/">Board</a></p>
<table><tr><th>Date</th><th>Customer</th><th>Request</th><th>Status</th><th>Notes</th></tr>${rows}</table></body></html>`;
}

app.listen(PORT, () => console.log('Running'));
