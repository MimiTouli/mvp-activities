'use strict';
// Envoi d'e-mails (confirmation d'adresse, mot de passe oublié), sans dépendance.
//  - BREVO_API_KEY  : envoi réel via Brevo (https://brevo.com, offre gratuite ~300 e-mails/jour, pas besoin de nom de domaine :
//                     il suffit de vérifier ton adresse d'expéditeur dans Brevo). MAIL_FROM doit être cette adresse vérifiée.
//  - RESEND_API_KEY : envoi réel via Resend (https://resend.com) ; en gratuit sans domaine à toi, Resend n'envoie qu'à TON adresse.
//  - Aucune clé     : le mail est AFFICHÉ DANS LE TERMINAL du serveur (développement : tu copies le lien dans ton navigateur).
// MAIL_FROM : « Activités <no-reply@ton-domaine.fr> » ou simplement une adresse.
const outbox = []; // derniers e-mails (utilisé par les tests)

function parseFrom(v) {
  const m = String(v || '').match(/^\s*(?:"?([^"<]*?)"?\s*)?<([^>]+)>\s*$/);
  return m ? { name: (m[1] || 'Activités').trim() || 'Activités', email: m[2].trim() } : { name: 'Activités', email: String(v || '').trim() };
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
      body: JSON.stringify({ sender, to: [{ email: to }], subject, textContent: text }),
    });
    if (!res.ok) throw new Error(`Envoi d'e-mail impossible (Brevo ${res.status}) : ${await res.text()}`);
    return;
  }
  if (process.env.RESEND_API_KEY) {
    const res = await fetch('https://api.resend.com/emails', {
      method: 'POST',
      headers: { Authorization: `Bearer ${process.env.RESEND_API_KEY}`, 'Content-Type': 'application/json' },
      body: JSON.stringify({ from: process.env.MAIL_FROM || 'Activités <onboarding@resend.dev>', to: [to], subject, text }),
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
