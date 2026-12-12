'use strict';
// Envoi d'e-mails (confirmation d'adresse, mot de passe oublié), sans dépendance.
//  - BREVO_API_KEY  : envoi réel via Brevo (https://brevo.com, offre gratuite ~300 e-mails/jour, pas besoin de nom de domaine :
//                     il suffit de vérifier ton adresse d'expéditeur dans Brevo). MAIL_FROM doit être cette adresse vérifiée.
//  - RESEND_API_KEY : envoi réel via Resend (https://resend.com) ; en gratuit sans domaine à toi, Resend n'envoie qu'à TON adresse.
//  - Aucune clé     : le mail est AFFICHÉ DANS LE TERMINAL du serveur (développement : tu copies le lien dans ton navigateur).
// MAIL_FROM : « LINKZ <no-reply@ton-domaine.fr> » ou simplement une adresse.
const outbox = []; // derniers e-mails (utilisé par les tests)

function parseFrom(v) {
  const m = String(v || '').match(/^\s*(?:"?([^"<]*?)"?\s*)?<([^>]+)>\s*$/);
  return m ? { name: (m[1] || 'LINKZ').trim() || 'LINKZ', email: m[2].trim() } : { name: 'LINKZ', email: String(v || '').trim() };
}

// ---------- version HTML (générée à partir du texte) : lien cliquable + bouton ----------
const escHtml = (s) => String(s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const URL_ONLY = /^https?:\/\/\S+$/;

function buttonLabel(subject) {
  if (/mot de passe/i.test(subject)) return 'Choisir un nouveau mot de passe';
  if (/confirm|v[ée]rifi|active/i.test(subject)) return 'Confirmer mon adresse';
  return 'Ouvrir le lien';
}

function toHtml(text, subject) {
  const blocks = String(text).split(/\n\s*\n/).map((b) => b.trim()).filter(Boolean);
  const body = blocks.map((b) => {
    if (URL_ONLY.test(b)) {
      const u = escHtml(b);
      return `<p style="margin:24px 0"><a href="${u}" style="display:inline-block;background:#C2381C;color:#ffffff;text-decoration:none;font-weight:700;padding:14px 22px;border-radius:12px">${escHtml(buttonLabel(subject))}</a></p>
<p style="margin:0 0 16px;font-size:13px;color:#5B5868">Si le bouton ne marche pas, copie ce lien dans ton navigateur :<br><a href="${u}" style="color:#9E2C14;word-break:break-all">${u}</a></p>`;
    }
    const html = escHtml(b).replace(/https?:\/\/[^\s<]+/g, (u) => `<a href="${u}" style="color:#9E2C14">${u}</a>`).replace(/\n/g, '<br>');
    return `<p style="margin:0 0 16px">${html}</p>`;
  }).join('\n');
  return `<!doctype html><html lang="fr"><body style="margin:0;padding:24px;background:#FAF8F4;font-family:Arial,Helvetica,sans-serif;font-size:16px;line-height:1.5;color:#1D1B2E">
<div style="max-width:480px;margin:0 auto;background:#ffffff;border:1px solid #E7E3DA;border-radius:16px;padding:24px">
<div style="font-family:Arial Black,Arial,Helvetica,sans-serif;font-weight:900;font-size:30px;letter-spacing:1px;color:#001F70;margin:0 0 4px">LINKZ</div>
<div style="width:64px;height:5px;border-radius:3px;background:#FECA00;margin:0 0 20px"></div>
${body}
</div></body></html>`;
}

async function send({ to, subject, text }) {
  outbox.push({ to, subject, text });
  if (outbox.length > 50) outbox.shift();
  if (process.env.BREVO_API_KEY) {
    const sender = parseFrom(process.env.MAIL_FROM);
    if (!sender.email) throw new Error('MAIL_FROM manquant (adresse d\'expéditeur vérifiée dans Brevo)');
    const res = await fetch('https://api.brevo.com/v3/smtp/email', {
      method: 'POST',
      headers: { 'api-key': process.env.BREVO_API_KEY, 'content-type': 'application/json', accept: 'application/json' },
      body: JSON.stringify({ sender, to: [{ email: to }], subject, textContent: text, htmlContent: toHtml(text, subject) }),
    });
    if (!res.ok) throw new Error(`Envoi d'e-mail impossible (Brevo ${res.status}) : ${await res.text()}`);
    return;
  }
  if (process.env.RESEND_API_KEY) {
    const res = await fetch('https://api.resend.com/emails', {
      method: 'POST',
      headers: { Authorization: `Bearer ${process.env.RESEND_API_KEY}`, 'Content-Type': 'application/json' },
      body: JSON.stringify({ from: process.env.MAIL_FROM || 'LINKZ <onboarding@resend.dev>', to: [to], subject, text, html: toHtml(text, subject) }),
    });
    if (!res.ok) throw new Error(`Envoi d'e-mail impossible (Resend ${res.status}) : ${await res.text()}`);
    return;
  }
  if (process.env.NODE_ENV !== 'test') {
    console.log(`\n──── E-MAIL (non envoyé : aucune clé BREVO_API_KEY / RESEND_API_KEY) ────\nÀ : ${to}\nObjet : ${subject}\n\n${text}\n─────────────────────────────────────────────────\n`);
  }
}

const configured = () => !!(process.env.BREVO_API_KEY || process.env.RESEND_API_KEY);
module.exports = { send, outbox, configured };
