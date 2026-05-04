const fs = require('fs');
const path = require('path');

const LOG_PATH = path.join(__dirname, '..', 'data', 'magic-links.log');

function sendMagicLink(email, link, tenantName) {
  const stamp = new Date().toISOString();
  const block = [
    '---',
    `[${stamp}] Magic admin link for ${email} (${tenantName}):`,
    `         ${link}`,
    '         Expires in 15 minutes. Use it once.',
    '---',
    '',
  ].join('\n');
  console.log(block);
  try {
    fs.appendFileSync(LOG_PATH, block);
  } catch {}
}

module.exports = { sendMagicLink };
