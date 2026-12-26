export const DEFAULT_WHATSAPP_TEMPLATES = {
  romanUrdu: `Assalam-o-Alaikum {name}!
D Printing Hub se kaam karwane ka bohat shukriya. Umeed hai aapko printing ki quality aur service pasand aayi hogi!

Agar aap sirf 30 seconds nikaal kar hamare Google page par apna review share kar dein, to hamare liye bohat madad hogi:
{review_link}

Review mein agar {service} ka zikar kar dein to dusre customers ko asani hogi.
JazakAllah!
— Team D Printing Hub (Rawalpindi)`,
  english: `Hi {name},
Thank you for choosing D Printing Hub! We hope you're happy with the quality and turnaround of your order.

Could you take 30 seconds to leave us a quick Google review? Your feedback helps other businesses in Rawalpindi & Islamabad discover us:
{review_link}

Feel free to mention your order ({service}).
Thank you for your support!
— Team D Printing Hub`,
  followUp: `Assalam-o-Alaikum {name}, umeed hai sab khairiyat hogi!
Bas ek chhota sa reminder tha — agar waqt mile to hamare Google page par chhota sa review zaroor chhor dein:
{review_link}
Bohat shukriya!
— Team D Printing Hub`,
};

export function normalizeWhatsAppPhone(raw: string): string | null {
  if (!raw) return null;
  const lower = raw.toLowerCase();
  if (
    lower.includes('@lid') ||
    lower.includes('@g.us') ||
    lower.includes('@broadcast') ||
    lower.includes('@newsletter') ||
    lower.includes('status@')
  ) {
    return null;
  }

  const digits = raw.split('@')[0].replace(/\D/g, '');
  if (!digits || digits.length < 10) return null;

  // Reject WhatsApp internal LID IDs (14-15 digit opaque numbers, never real mobile numbers)
  if (digits.length >= 14) return null;

  if (digits.startsWith('0092')) {
    const pk = digits.slice(2);
    return /^923\d{9}$/.test(pk) ? pk : null;
  }
  if (digits.startsWith('92')) {
    return /^923\d{9}$/.test(digits) ? digits : null;
  }
  if (digits.startsWith('03') && digits.length === 11) {
    return `92${digits.slice(1)}`;
  }
  if (digits.startsWith('3') && digits.length === 10) {
    return `92${digits}`;
  }

  // Real international mobile numbers (10-13 digits)
  return digits.length >= 10 && digits.length <= 13 ? digits : null;
}

export function renderWhatsAppMessage(
  template: string,
  vars: { name: string; service?: string | null; reviewLink: string }
): string {
  const firstName = (vars.name || 'Friend').trim() || 'Friend';
  const serviceText = (vars.service || 'printing service').trim() || 'printing service';
  const linkText = (vars.reviewLink || 'https://maps.app.goo.gl/7mt1vd97MPDdNYPV7').trim();

  return template
    .replaceAll('{name}', firstName)
    .replaceAll('{service}', serviceText)
    .replaceAll('{review_link}', linkText);
}

export function buildWaMeUrl(phone: string, text: string): string {
  const normalized = normalizeWhatsAppPhone(phone) || phone.replace(/\D/g, '');
  return `https://wa.me/${normalized}?text=${encodeURIComponent(text)}`;
}
