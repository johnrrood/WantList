require('dotenv').config();
const express = require('express');
const path = require('path');
const fs = require('fs');
const sgMail = require('@sendgrid/mail');

const app = express();
const PORT = process.env.PORT || 3000;

const DATA_DIR = fs.existsSync('/data') ? '/data' : __dirname;
const DATA_FILE = path.join(DATA_DIR, 'requests.json');
const RETURN_URL = 'https://madisonvillegunco.com/whiteboard';
const STORE_EMAIL = 'john@madisonvillegunco.com';

if (process.env.SENDGRID_API_KEY) sgMail.setApiKey(process.env.SENDGRID_API_KEY);

const SEED = [
  { id: 'seed1', customer_number: 'SEED', name: '', type: 'buy', make: 'Remington', model: '810', caliber: '12ga', phone: '', message: 'Looking for an 810 Shotgun with wooden stock', status: 'open', notes: '', created_at: new Date(Date.now() - 86400000 * 2).toISOString() },
  { id: 'seed2', customer_number: 'SEED', name: '', type: 'buy', make: 'Ruger', model: '10/22', caliber: '.22 LR', phone: '', message: 'Butler Creek stock', status: 'open', notes: '', created_at: new Date(Date.now() - 86400000).toISOString() },
  { id: 'seed3', customer_number: 'SEED', name: '', type: 'sell', make: '', model: '', caliber: '', phone: '', message: 'Barrel threading / gunsmith work available', status: 'open', notes: '', created_at: new Date(Date.now() - 3600000 * 8).toISOString() }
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

function mailtoLink(r) {
  const specs = [r.make, r.model, r.caliber].filter(Boolean).join(' ');
  const item = specs || r.message.slice(0, 60);
  let subject, body;
  if (r.type === 'sell') {
    subject = `Interested in: ${item}`;
    body = `Hi,\n\nI'm interested in the item listed on the board:\n\n${r.message}\n${specs ? '\n' + specs : ''}\n\nPlease let me know more.\n\nThanks`;
  } else {
    subject = `I may have: ${item}`;
    body = `Hi,\n\nI may have what someone is looking for on the board:\n\n${r.message}\n${specs ? '\n' + specs : ''}\n\nLet me know if you'd like details.\n\nThanks`;
  }
  return `mailto:${STORE_EMAIL}?subject=${encodeURIComponent(subject)}&body=${encodeURIComponent(body)}`;
}

app.use(express.urlencoded({ extended: true }));
app.use(express.json());

app.get('/api/open', (req, res) => {
  const open = loadRequests().filter(r => r.status === 'open');
  res.json(open.map(r => ({
    name: r.name || '', type: r.type || 'buy', make: r.make || '', model: r.model || '',
    caliber: r.caliber || '', phone: r.phone || '', message: r.message, created_at: r.created_at
  })));
});

app.get('/', (req, res) => {
  res.send(renderBoard(loadRequests().filter(r => r.status === 'open')));
});

app.get('/post', (req, res) => {
  res.sendFile(path.join(__dirname, 'public', 'post.html'));
});

app.post('/submit', async (req, res) => {
  const message = (req.body.message || '').trim();
  const name = (req.body.name || '').trim();
  const type = req.body.type === 'sell' ? 'sell' : 'buy';
  const make = (req.body.make || '').trim();
  const model = (req.body.model || '').trim();
  const caliber = (req.body.caliber || '').trim();
  const phone = (req.body.phone || '').trim();
  const customer_number = (req.body.customer_number || 'Guest').trim() || 'Guest';

  if (message.length < 3) return res.status(400).send('Please enter a longer description.');

  const requests = loadRequests();
  requests.unshift({
    id: Date.now().toString(), customer_number, name, type, make, model, caliber, phone,
    message, status: 'open', notes: '', created_at: new Date().toISOString()
  });
  saveRequests(requests);

  if (process.env.SENDGRID_API_KEY) {
    try {
      await sgMail.send({
        to: process.env.EMAIL_TO || STORE_EMAIL,
        from: { email: process.env.EMAIL_FROM || STORE_EMAIL, name: process.env.EMAIL_FROM_NAME || 'Madisonville Gun Company & Rood Range' },
        replyTo: process.env.EMAIL_FROM || STORE_EMAIL,
        subject: `New ${type.toUpperCase()} – ${name || customer_number}`,
        text: `Type: ${type}\nName: ${name}\nMake: ${make}\nModel: ${model}\nCaliber: ${caliber}\nPhone: ${phone}\nCustomer: ${customer_number}\n\n${message}`,
        html: `<h2>New ${type.toUpperCase()}</h2><p><b>Name:</b> ${name || '(none)'}<br><b>Customer:</b> ${customer_number}<br><b>Make/Model:</b> ${make} ${model}<br><b>Caliber:</b> ${caliber}<br><b>Phone:</b> ${phone}</p><blockquote>${message.replace(/\n/g,'<br>')}</blockquote>`
      });
    } catch (e) { console.error(e); }
  }

  res.send(`<!DOCTYPE html><html><head><meta charset="UTF-8"></head><body><script>window.top.location.href=${JSON.stringify(RETURN_URL)};</script></body></html>`);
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
    ['status','notes','message','name','make','model','caliber','phone','type'].forEach(k => {
      if (req.body[k] !== undefined) item[k] = typeof req.body[k] === 'string' ? req.body[k].trim() : req.body[k];
    });
    saveRequests(requests);
  }
  res.redirect('/admin?password=' + encodeURIComponent(req.body.password));
});

app.post('/admin/delete', checkAuth, (req, res) => {
  saveRequests(loadRequests().filter(r => r.id !== req.body.id));
  res.redirect('/admin?password=' + encodeURIComponent(req.body.password));
});

app.use(express.static(path.join(__dirname, 'public')));

function renderBoard(requests) {
  const items = requests.map(r => {
    const d = new Date(r.created_at);
    const stamp = d.toLocaleDateString(undefined, { month: 'short', day: 'numeric' }) + ' · ' + d.toLocaleTimeString([], {hour: 'numeric', minute:'2-digit'});
    const badge = r.type === 'sell' ? '<span class="badge sell">For Sale</span>' : '<span class="badge buy">Wanted</span>';
    const specs = [r.make, r.model, r.caliber].filter(Boolean).join(' · ');
    const nameLine = r.name ? `<div class="name">${r.name.replace(/</g,'<')}</div>` : '';
    const specLine = specs ? `<div class="specs">${specs.replace(/</g,'<')}</div>` : '';
    const btnLabel = r.type === 'sell' ? 'I’m Interested' : 'I May Have One';
    const mail = mailtoLink(r);
    return `<article class="item ${r.type||'buy'}">
      <div class="meta">${badge}<time>${stamp}</time></div>
      ${nameLine}${specLine}
      <div class="msg">${r.message.replace(/</g,'<').replace(/\n/g,'<br>')}</div>
      <a class="email-btn" href="${mail}" target="_blank">${btnLabel}</a>
    </article>`;
  }).join('') || '<p class="empty">Nothing posted yet.</p>';

  return `<!DOCTYPE html><html lang="en"><head><meta charset="UTF-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>Board</title>
<style>
:root{--gold:#d7b15b;--bg:#111;--card:#1a1a1a;--text:#eee;--muted:#888}
body{font-family:-apple-system,BlinkMacSystemFont,"Segoe UI",Roboto,sans-serif;background:var(--bg);color:var(--text);margin:0;padding:24px 16px}
.wrap{max-width:960px;margin:0 auto}header{text-align:center;margin-bottom:28px}h1{font-size:26px;font-weight:600;margin:0 0 6px}.sub{color:var(--muted);font-size:15px;margin:0}
.grid{display:grid;grid-template-columns:1fr 1fr;gap:14px}.item{background:var(--card);border:1px solid #2a2a2a;border-radius:8px;padding:14px 16px;display:flex;flex-direction:column}
.item.buy{border-left:3px solid #4a9eff}.item.sell{border-left:3px solid var(--gold)}
.meta{display:flex;justify-content:space-between;align-items:center;margin-bottom:8px}
.badge{font-size:11px;font-weight:600;text-transform:uppercase;letter-spacing:.5px;padding:3px 8px;border-radius:4px}
.badge.buy{background:#1a2f4a;color:#7eb6ff}.badge.sell{background:#3a2e14;color:var(--gold)}
time{color:var(--muted);font-size:12px}.name{color:var(--gold);font-size:14px;margin-bottom:2px}.specs{color:#aaa;font-size:13px;margin-bottom:6px}.msg{font-size:15px;line-height:1.45;flex:1}
.email-btn{display:inline-block;margin-top:12px;align-self:flex-start;background:transparent;color:var(--gold);border:1px solid var(--gold);font-size:13px;font-weight:600;padding:6px 12px;border-radius:5px;text-decoration:none}
.email-btn:hover{background:var(--gold);color:#111}
.empty{text-align:center;color:var(--muted);padding:40px 0;grid-column:1/-1}.actions{text-align:center;margin-top:32px}
.post{display:inline-block;background:var(--gold);color:#111;font-weight:600;padding:12px 28px;border-radius:6px;text-decoration:none}
.admin{text-align:center;margin-top:20px;font-size:12px}.admin a{color:#555;text-decoration:none}
@media(max-width:700px){.grid{grid-template-columns:1fr}}
</style></head><body><div class="wrap"><header><h1>Board</h1><p class="sub">Wanted & For Sale</p></header>
<div class="grid">${items}</div>
<div class="actions"><a class="post" href="/post">Post</a></div>
<div class="admin"><a href="/admin">Admin</a></div>
</div></body></html>`;
}

function renderAdmin(requests, password) {
  const rows = requests.map(r => `
    <tr>
      <td>${new Date(r.created_at).toLocaleDateString()}</td>
      <td><form method="POST" action="/admin/update" style="display:inline"><input type="hidden" name="password" value="${password}"><input type="hidden" name="id" value="${r.id}">
        <select name="type"><option value="buy" ${r.type==='buy'?'selected':''}>Wanted</option><option value="sell" ${r.type==='sell'?'selected':''}>For Sale</option></select></td>
      <td><input name="name" value="${(r.name||'').replace(/"/g,'"')}" style="width:90px"></td>
      <td><input name="make" value="${(r.make||'').replace(/"/g,'"')}" style="width:80px"></td>
      <td><input name="model" value="${(r.model||'').replace(/"/g,'"')}" style="width:80px"></td>
      <td><input name="caliber" value="${(r.caliber||'').replace(/"/g,'"')}" style="width:70px"></td>
      <td><input name="phone" value="${(r.phone||'').replace(/"/g,'"')}" style="width:100px"></td>
      <td><textarea name="message" style="width:180px;height:50px">${(r.message||'').replace(/</g,'<')}</textarea></td>
      <td><select name="status"><option ${r.status==='open'?'selected':''}>open</option><option ${r.status==='matched'?'selected':''}>matched</option><option ${r.status==='closed'?'selected':''}>closed</option></select>
        <button>Save</button></form>
        <form method="POST" action="/admin/delete" style="display:inline" onsubmit="return confirm('Delete?')"><input type="hidden" name="password" value="${password}"><input type="hidden" name="id" value="${r.id}"><button style="color:#c00">Delete</button></form>
      </td>
    </tr>`).join('');
  return `<!DOCTYPE html><html><head><title>Admin</title><style>body{font-family:sans-serif;margin:16px;background:#f5f5f5;font-size:14px}table{width:100%;border-collapse:collapse;background:#fff}th,td{border:1px solid #ddd;padding:6px;vertical-align:top}th{background:#222;color:#fff}input,textarea,select{font-size:13px;padding:4px}</style></head><body>
<h1>Requests</h1><p><a href="/">← Board</a></p><table><tr><th>Date</th><th>Type</th><th>Name</th><th>Make</th><th>Model</th><th>Caliber</th><th>Phone</th><th>Message</th><th>Actions</th></tr>${rows}</table></body></html>`;
}

app.listen(PORT, () => console.log('Data file:', DATA_FILE));
