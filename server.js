require('dotenv').config();
const express = require('express');
const path = require('path');
const fs = require('fs');
const sgMail = require('@sendgrid/mail');

const app = express();
const PORT = process.env.PORT || 3000;
const DATA_FILE = path.join(__dirname, 'requests.json');

sgMail.setApiKey(process.env.SENDGRID_API_KEY);

function loadRequests() {
  try {
    if (fs.existsSync(DATA_FILE)) {
      return JSON.parse(fs.readFileSync(DATA_FILE, 'utf8'));
    }
  } catch (e) {}
  return [];
}

function saveRequests(requests) {
  fs.writeFileSync(DATA_FILE, JSON.stringify(requests, null, 2));
}

app.use(express.urlencoded({ extended: true }));
app.use(express.json());
app.use(express.static(path.join(__dirname, 'public')));

// Public board
app.get('/', (req, res) => {
  const requests = loadRequests().filter(r => r.status === 'open');
  res.send(renderPublicBoard(requests));
});

// Customer form
app.get('/post', (req, res) => {
  res.sendFile(path.join(__dirname, 'public', 'post.html'));
});

// Submit
app.post('/submit', async (req, res) => {
  const { customer_number, message } = req.body;
  if (!customer_number || !message || message.trim().length < 3) {
    return res.status(400).send('Please provide a valid request.');
  }

  const requests = loadRequests();
  requests.unshift({
    id: Date.now().toString(),
    customer_number: customer_number.trim(),
    message: message.trim(),
    status: 'open',
    notes: '',
    created_at: new Date().toISOString()
  });
  saveRequests(requests);

  const msg = {
    to: process.env.EMAIL_TO || 'john@madisonvillegunco.com',
    from: {
      email: process.env.EMAIL_FROM || 'john@madisonvillegunco.com',
      name: process.env.EMAIL_FROM_NAME || 'Madisonville Gun Company & Rood Range'
    },
    replyTo: process.env.EMAIL_FROM || 'john@madisonvillegunco.com',
    subject: `New Wanted Request – Customer #${customer_number}`,
    text: `Customer Number: ${customer_number}\n\nRequest:\n${message.trim()}`,
    html: `
      <h2>New Wanted Request</h2>
      <p><strong>Customer Number:</strong> ${customer_number}</p>
      <blockquote style="background:#f5f5f5;padding:12px;border-left:4px solid #333;">
        ${message.trim().replace(/\n/g, '<br>')}
      </blockquote>
      <p><a href="${process.env.RENDER_EXTERNAL_URL || 'https://wantlist-ydw8.onrender.com'}/admin">View & action</a></p>
    `
  };

  try { await sgMail.send(msg); } catch (err) { console.error(err); }
  res.redirect('/thanks');
});

app.get('/thanks', (req, res) => {
  res.sendFile(path.join(__dirname, 'public', 'thanks.html'));
});

function checkAuth(req, res, next) {
  const password = req.query.password || req.body.password;
  if (password === process.env.ADMIN_PASSWORD) return next();
  res.status(401).send(`
    <form method="GET" action="/admin" style="font-family:sans-serif;max-width:300px;margin:80px auto;text-align:center;">
      <h2>Admin Login</h2>
      <input type="password" name="password" placeholder="Password" style="padding:8px;width:100%;margin:10px 0;">
      <button type="submit" style="padding:8px 16px;">Login</button>
    </form>
  `);
}

app.get('/admin', checkAuth, (req, res) => {
  res.send(renderAdmin(loadRequests(), req.query.password));
});

app.post('/admin/update', checkAuth, (req, res) => {
  const { id, status, notes } = req.body;
  const requests = loadRequests();
  const item = requests.find(r => r.id === id);
  if (item) {
    if (status) item.status = status;
    if (notes !== undefined) item.notes = notes;
    saveRequests(requests);
  }
  res.redirect('/admin?password=' + encodeURIComponent(req.body.password));
});

function renderPublicBoard(requests) {
  const cards = requests.map(r => `
    <div class="card">
      <div class="date">${new Date(r.created_at).toLocaleDateString()}</div>
      <div class="msg">${r.message.replace(/\n/g, '<br>')}</div>
    </div>
  `).join('') || '<p class="empty">No open requests right now.</p>';

  return `
    <!DOCTYPE html>
    <html>
    <head>
      <title>Wanted Board | Madisonville Gun Company</title>
      <meta name="viewport" content="width=device-width, initial-scale=1">
      <style>
        body { font-family: -apple-system, sans-serif; background:#111; color:#eee; margin:0; padding:20px; }
        .wrap { max-width:800px; margin:0 auto; }
        h1 { color:#f2d184; text-align:center; }
        .subtitle { text-align:center; color:#aaa; margin-bottom:30px; }
        .card { background:#1a1a1a; border:1px solid #d7b15b; border-radius:8px; padding:16px; margin-bottom:12px; }
        .date { color:#999; font-size:12px; margin-bottom:6px; }
        .msg { font-size:16px; line-height:1.4; }
        .empty { text-align:center; color:#666; }
        .post-btn { display:block; text-align:center; margin:30px auto; background:#d7b15b; color:#111; font-weight:bold; padding:12px 24px; border-radius:6px; text-decoration:none; width:fit-content; }
      </style>
    </head>
    <body>
      <div class="wrap">
        <h1>WANTED BOARD</h1>
        <p class="subtitle">Open requests from customers. Stop by or call if you can help.</p>
        ${cards}
        <a class="post-btn" href="/post">Post a Wanted Item</a>
      </div>
    </body>
    </html>
  `;
}

function renderAdmin(requests, password) {
  const rows = requests.map(r => `
    <tr>
      <td>${new Date(r.created_at).toLocaleString()}</td>
      <td>${r.customer_number}</td>
      <td>${r.message.replace(/\n/g, '<br>')}</td>
      <td>
        <form method="POST" action="/admin/update" style="margin:0;">
          <input type="hidden" name="password" value="${password}">
          <input type="hidden" name="id" value="${r.id}">
          <select name="status" onchange="this.form.submit()">
            <option value="open" ${r.status==='open'?'selected':''}>Open</option>
            <option value="matched" ${r.status==='matched'?'selected':''}>Matched</option>
            <option value="closed" ${r.status==='closed'?'selected':''}>Closed</option>
          </select>
        </form>
      </td>
      <td>
        <form method="POST" action="/admin/update">
          <input type="hidden" name="password" value="${password}">
          <input type="hidden" name="id" value="${r.id}">
          <input type="hidden" name="status" value="${r.status}">
          <input type="text" name="notes" value="${(r.notes||'').replace(/"/g,'"')}" placeholder="Notes" style="width:160px;">
          <button>Save</button>
        </form>
      </td>
    </tr>
  `).join('');

  return `
    <!DOCTYPE html>
    <html>
    <head><title>Admin – Wanted Requests</title>
    <style>
      body { font-family:sans-serif; margin:20px; background:#f5f5f5; }
      table { width:100%; border-collapse:collapse; background:white; }
      th,td { border:1px solid #ddd; padding:8px; vertical-align:top; }
      th { background:#222; color:white; }
    </style></head>
    <body>
      <h1>Wanted Requests</h1>
      <p><a href="/">View public board</a></p>
      <table>
        <tr><th>Date</th><th>Customer</th><th>Request</th><th>Status</th><th>Notes</th></tr>
        ${rows || '<tr><td colspan="5">None yet</td></tr>'}
      </table>
    </body></html>
  `;
}

app.listen(PORT, () => console.log(`Running on ${PORT}`));
