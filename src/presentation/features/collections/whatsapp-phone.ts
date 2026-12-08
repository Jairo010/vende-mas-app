const ECUADOR_COUNTRY_CODE = '593';

/**
 * Phone in the international format WhatsApp expects: `0991234567` → `593991234567`.
 * Returns null when it does not look like a phone number.
 */
export function toWhatsAppPhone(phone: string | null | undefined): string | null {
  const digits = (phone ?? '').replace(/\D/g, '');
  if (digits.length < 7) return null;
  if (digits.startsWith(ECUADOR_COUNTRY_CODE)) return digits;
  if (digits.startsWith('0')) return `${ECUADOR_COUNTRY_CODE}${digits.slice(1)}`;
  return `${ECUADOR_COUNTRY_CODE}${digits}`;
}
