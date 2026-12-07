require('dotenv').config();
const express = require('express');
const path = require('path');
const sgMail = require('@sendgrid/mail');

const app = express();
const PORT = process.env.PORT || 3000;

sgMail.setApiKey(process.env.SENDGRID_API_KEY);

app.use(express.urlencoded({ extended: true }));
app.use(express.static(path.join(__dirname, 'public')));

app.get('/', (req, res) => {
  res.sendFile(path.join(__dirname, 'public', 'index.html'));
});

app.post('/submit', async (req, res) => {
  const { customer_number, message } = req.body;

  if (!customer_number || !message || message.trim().length < 3) {
    return res.status(400).send('Please provide a valid request.');
  }

  const msg = {
    to: process.env.EMAIL_TO || 'john@madisonvillegunco.com',
    from: process.env.EMAIL_FROM || 'john@madisonvillegunco.com',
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
  };

  try {
    await sgMail.send(msg);
    res.redirect('/thanks');
  } catch (err) {
    console.error('SendGrid error:', err);
    res.status(500).send('Something went wrong. Please call the store.');
  }
});

app.get('/thanks', (req, res) => {
  res.sendFile(path.join(__dirname, 'public', 'thanks.html'));
});

app.listen(PORT, () => {
  console.log(`Wanted board running on port ${PORT}`);
});
