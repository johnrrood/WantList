require('dotenv').config();
const express = require('express');
const path = require('path');
const nodemailer = require('nodemailer');

const app = express();
const PORT = process.env.PORT || 3000;

// Email transporter
const transporter = nodemailer.createTransport({
  host: process.env.SMTP_HOST,
  port: Number(process.env.SMTP_PORT) || 587,
  secure: process.env.SMTP_SECURE === 'true',
  auth: {
    user: process.env.SMTP_USER,
    pass: process.env.SMTP_PASS
  }
});

app.use(express.urlencoded({ extended: true }));
app.use(express.static(path.join(__dirname, 'public')));

// Customer form
app.get('/', (req, res) => {
  res.sendFile(path.join(__dirname, 'public', 'index.html'));
});

// Submit request
app.post('/submit', async (req, res) => {
  const { customer_number, message } = req.body;

  if (!customer_number || !message || message.trim().length < 3) {
    return res.status(400).send('Please provide a valid request.');
  }

  try {
    await transporter.sendMail({
      from: process.env.EMAIL_FROM,
      to: process.env.EMAIL_TO,
      subject: `New Wanted Request – Customer #${customer_number}`,
      text: `Customer Number: ${customer_number}\n\nRequest:\n${message.trim()}\n\nSubmitted: ${new Date().toLocaleString()}`,
      html: `
        <h2>New Wanted Request</h2>
        <p><strong>Customer Number:</strong> ${customer_number}</p>
        <p><strong>Request:</strong></p>
        <blockquote style="background:#f5f5f5;padding:12px;border-left:4px solid #333;">
          ${message.trim().replace(/\n/g, '<br>')}
        </blockquote>
        <p><small>${new Date().toLocaleString()}</small></p>
      `
    });

    res.redirect('/thanks');
  } catch (err) {
    console.error('Email error:', err);
    res.status(500).send('Something went wrong. Please call the store.');
  }
});

app.get('/thanks', (req, res) => {
  res.sendFile(path.join(__dirname, 'public', 'thanks.html'));
});

app.listen(PORT, () => {
  console.log(`Wanted board running on port ${PORT}`);
});
