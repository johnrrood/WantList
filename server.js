require('dotenv').config();
const express = require('express');
const path = require('path');
const Database = require('better-sqlite3');
const nodemailer = require('nodemailer');

const app = express();
const PORT = process.env.PORT || 3000;

// Database
const db = new Database('requests.db');
db.exec(`
  CREATE TABLE IF NOT EXISTS requests (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    customer_number TEXT NOT NULL,
    message TEXT NOT NULL,
    created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
    status TEXT DEFAULT 'open'
  )
`);

// Email transporter
const transporter = nodemailer.createTransport({
  host: process.env.SMTP_HOST,
  port: process.env.SMTP_PORT || 587,
  secure: process.env.SMTP_SECURE === 'true',
  auth: {
    user: process.env.SMTP_USER,
    pass: process.env.SMTP_PASS
  }
});

app.use(express.urlencoded({ extended: true }));
app.use(express.json());
app.use(express.static(path.join(__dirname, 'public')));

// Customer form page
app.get('/', (req, res) => {
  const customer = req.query.customer || '';
  res.sendFile(path.join(__dirname, 'public', 'index.html'));
});

// Submit request
app.post('/submit', async (req, res) => {
  const { customer_number, message } = req.body;

  if (!customer_number || !message || message.trim().length < 5) {
    return res.status(400).send('Please provide a valid request.');
  }

  try {
    // Save to database
    const stmt = db.prepare(
      'INSERT INTO requests (customer_number, message) VALUES (?, ?)'
    );
    const info = stmt.run(customer_number.trim(), message.trim());

    // Send email
    await transporter.sendMail({
      from: process.env.EMAIL_FROM,
      to: process.env.EMAIL_TO,
      subject: `New Wanted Request from Customer #${customer_number}`,
      text: `Customer Number: ${customer_number}\n\nRequest:\n${message.trim()}\n\n---\nSubmitted at ${new Date().toLocaleString()}`,
      html: `
        <h2>New Wanted Request</h2>
        <p><strong>Customer Number:</strong> ${customer_number}</p>
        <p><strong>Request:</strong></p>
        <blockquote style="background:#f5f5f5;padding:12px;border-left:4px solid #333;">${message.trim().replace(/\n/g, '<br>')}</blockquote>
        <p><small>Submitted ${new Date().toLocaleString()}</small></p>
      `
    });

    res.redirect('/thanks');
  } catch (err) {
    console.error(err);
    res.status(500).send('Something went wrong. Please try again or call the store.');
  }
});

// Confirmation page
app.get('/thanks', (req, res) => {
  res.sendFile(path.join(__dirname, 'public', 'thanks.html'));
});

// Simple admin view (protect with a basic password in production)
app.get('/admin', (req, res) => {
  const password = req.query.password;
  if (password !== process.env.ADMIN_PASSWORD) {
    return res.status(401).send('Unauthorized');
  }

  const requests = db.prepare('SELECT * FROM requests ORDER BY created_at DESC').all();
  res.json(requests);
});

app.listen(PORT, () => {
  console.log(`Wanted board running on port ${PORT}`);
});
