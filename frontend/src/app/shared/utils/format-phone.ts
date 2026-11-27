/** Format Brazilian phone numbers for display without changing the API value. */
export function formatPhone(phone: string): string {
  const normalized = phone.trim().replace(/[\s().-]/g, '');
  const brazilianInternational = /^\+55\d{10,11}$/.test(normalized);
  const national = brazilianInternational ? normalized.slice(3) : normalized;
  if (!/^\d{10,11}$/.test(national)) return phone;
  const areaCode = national.slice(0, 2);
  const subscriber = national.slice(2);
  const formatted = subscriber.length === 9
    ? `${subscriber[0]} ${subscriber.slice(1, 5)}-${subscriber.slice(5)}`
    : `${subscriber.slice(0, 4)}-${subscriber.slice(4)}`;
  return `${brazilianInternational ? '+55 ' : ''}(${areaCode}) ${formatted}`;
}

/** Build a WhatsApp link only for recognized Brazilian phone numbers. */
export function brazilianWhatsAppHref(phone: string): string | null {
  const normalized = phone.trim().replace(/[\s().-]/g, '');
  if (/^\+55\d{10,11}$/.test(normalized)) return `https://wa.me/${normalized.slice(1)}`;
  if (/^55\d{10,11}$/.test(normalized)) return `https://wa.me/${normalized}`;
  if (/^\d{10,11}$/.test(normalized)) return `https://wa.me/55${normalized}`;
  return null;
}
